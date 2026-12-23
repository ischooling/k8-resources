(function () {
	function toInt(value) {
		var n = parseInt(value, 10);
		return isNaN(n) ? 0 : n;
	}

	function apiUrl(path) {
		return CONTEXT_PATH + UNIQUEUUID + "/dashboard/" + path;
	}

	function showSubjectVersionMessage(type, message) {
		var $msg = $('#msgTheme2');
		var $serverMsg = $('.server-message');
		if ($msg.length > 0 && $serverMsg.length > 0) {
			$msg.removeClass('error success notification');
			if (type === 1 || type === true) {
				$msg.addClass('success');
				$msg.html('<i class="fa fa-check"></i>&nbsp;' + message);
			} else if (type === 2) {
				$msg.addClass('notification');
				$msg.html('<i class="fa fa-info"></i>&nbsp;' + message);
			} else {
				$msg.addClass('error');
				$msg.html('<i class="fa fa-times"></i>&nbsp;' + message);
			}
			$serverMsg.addClass('show');
			setTimeout(function () {
				$serverMsg.removeClass('show');
			}, 3000);
		} else {
			if (typeof showMessageTheme2 === "function") {
				showMessageTheme2(type, message, "", true);
			} else if (typeof showMessage === "function") {
				showMessage(type === 0, message, "", true);
			} else {
				alert(message);
			}
		}
	}

	var baseSubjectsById = {};

	function computeNextVersionCode(code) {
		var value = (code || "").trim();
		if (!value) return "";

		// Match ending like V1, V2, V10 etc.
		var match = value.match(/^(.*?)(?:-)?V(\d+)$/i);

		if (match) {
			var prefix = (match[1] || "").trim();
			var currentVersion = parseInt(match[2], 10);

			if (!isNaN(currentVersion)) {
				return prefix + "-V" + (currentVersion + 1);
			}
		}

		// If no version found, assume first version and make V2
		return value + "-V2";
	}

	function renderBaseSubjects(select, list) {
		select.empty();
		select.append($("<option>").val("0").text("Select Subject"));
		baseSubjectsById = {};
		for (var i = 0; i < list.length; i++) {
			var item = list[i];
			baseSubjectsById[item.subjectId] = item;
			var label = (item.subjectName || "") + (item.subjectCode ? " (" + item.subjectCode + ")" : "");
			select.append($("<option>").val(item.subjectId).text(label));
		}
	}

	function loadBaseSubjects() {
		var standardId = toInt($("#versionStandardId").val());
		var courseProId = toInt($("#versionCourseProId").val());
		if (!standardId || !courseProId) {
			renderBaseSubjects($("#versionSourceSubjectId"), []);
			return;
		}

		$.ajax({
			type: "GET",
			url: apiUrl("subject-version/base-subjects"),
			data: { standardId: standardId, courseProId: courseProId },
			success: function (data) {
				var list = [];
				try {
					list = typeof data === "string" ? JSON.parse(data) : data;
				} catch (e) {
					list = [];
				}
				renderBaseSubjects($("#versionSourceSubjectId"), list);
			},
			error: function () {
				renderBaseSubjects($("#versionSourceSubjectId"), []);
			},
		});
	}

	function onSelectBaseSubject() {
		var baseSubjectId = toInt($("#versionSourceSubjectId").val());
		if (!baseSubjectId) {
			$("#versionPid").val("");
			$("#versionCourseId").val("");
			$("#versionSubjectCode").val("");
			$("#versionFullTimeCourseId").val("");
			$("#versionSubjectName").val("");
			return;
		}
		$("#versionPid").val(baseSubjectId);

		var base = baseSubjectsById[baseSubjectId];
		if (base) {
			if (base.pid) {
				$("#versionPid").val(base.pid);
			}
			if (base.courseId) {
				$("#versionCourseId").val(base.courseId);
			}
			if (base.fullTimeCourseId) {
				$("#versionFullTimeCourseId").val(base.fullTimeCourseId);
			}
			if (base.subjectName) {
				$("#versionSubjectName").val(base.subjectName);
			}
			var nextCode = computeNextVersionCode(base.subjectCode);
			if (nextCode) {
				$("#versionSubjectCode").val(nextCode);
			}
		}
	}

	var VERSION_PAGE_SIZE = 5;
	var createdVersions = [];
	var versionPage = 0;

	function versionTableMessage(text) {
		$("#subjectVersionTable tbody").html($("<tr>").append($("<td colspan='6' class='text-center'>").text(text)));
		$("#subjectVersionPager").hide();
	}

	function renderVersions() {
		var total = createdVersions.length;
		if (!total) {
			versionTableMessage($("#versionCreatedDate").val() ? "No versions created on this date" : "No versions created yet");
			return;
		}
		var start = versionPage * VERSION_PAGE_SIZE;
		var end = Math.min(start + VERSION_PAGE_SIZE, total);
		var body = $("#subjectVersionTable tbody").empty();
		createdVersions.slice(start, end).forEach(function (item) {
			var grade = $("#versionStandardId option[value='" + toInt(item.standardId) + "']").text().trim();
			var row = $("<tr>");
			[item.subjectName, grade, item.previousSubjectCode, item.subjectCode, item.fullTimeCourseId, item.createdDate]
				.forEach(function (value) {
					row.append($("<td>").text(value || "-"));
				});
			body.append(row);
		});
		$("#subjectVersionCount").text((start + 1) + "-" + end + " of " + total);
		$("#subjectVersionPrev").prop("disabled", versionPage === 0);
		$("#subjectVersionNext").prop("disabled", end >= total);
		$("#subjectVersionPager").toggle(total > VERSION_PAGE_SIZE);
	}

	function selectToday() {
		var now = new Date();
		var pad = function (n) { return (n < 10 ? "0" : "") + n; };
		$("#versionCreatedDate").val(now.getFullYear() + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate()));
	}

	function loadVersions() {
		var createdDate = $("#versionCreatedDate").val();
		$.ajax({
			type: "GET",
			url: apiUrl("subject-version/list"),
			data: { createdDate: createdDate },
			success: function (data) {
				// A slower reply for a date that is no longer selected
				if (createdDate !== $("#versionCreatedDate").val()) {
					return;
				}
				try {
					createdVersions = (typeof data === "string" ? JSON.parse(data) : data) || [];
				} catch (e) {
					versionTableMessage("Could not load the versions");
					return;
				}
				versionPage = 0;
				renderVersions();
			},
			error: function () {
				versionTableMessage("Could not load the versions");
			},
		});
	}

	/** The old subject is gone from the dropdown now, so start again with the same grade. */
	function refreshAfterCreate() {
		$("#versionSourceSubjectId").val("0");
		onSelectBaseSubject();
		loadBaseSubjects();
		selectToday();
		loadVersions();
	}

	function createVersion() {
		var sourceSubjectId = toInt($("#versionSourceSubjectId").val());
		var standardId = toInt($("#versionStandardId").val());
		var courseProId = toInt($("#versionCourseProId").val());
		var courseId = toInt($("#versionCourseId").val());
		var pid = toInt($("#versionPid").val());
		var fullTimeCourseId = ($("#versionFullTimeCourseId").val() || "").trim();
		var subjectName = ($("#versionSubjectName").val() || "").trim();
		var subjectCode = ($("#versionSubjectCode").val() || "").trim();

		if (!sourceSubjectId) {
			showSubjectVersionMessage(0, "Please select a base subject");
			return;
		}
		if (!standardId) {
			showSubjectVersionMessage(0, "Please select grade");
			return;
		}
		if (!courseProId) {
			showSubjectVersionMessage(0, "COURSE_PRO_ID is required");
			return;
		}

		var payload = {
			sourceSubjectId: sourceSubjectId,
			standardId: standardId,
			courseProId: courseProId,
			courseId: courseId || null,
			fullTimeCourseId: fullTimeCourseId || null,
			pid: pid || sourceSubjectId,
			subjectName: subjectName || null,
			subjectCode: subjectCode || null,
		};

		// A second click would create the version twice
		var button = $("#createSubjectVersionBtn").prop("disabled", true);
		$.ajax({
			type: "POST",
			url: apiUrl("subject-version/clone"),
			contentType: "application/json",
			data: JSON.stringify(payload),
			success: function (data) {
				var resp = {};
				try {
					resp = typeof data === "string" ? JSON.parse(data) : data;
				} catch (e) {
					resp = {};
				}
				if (resp && resp.status === "1") {
					showSubjectVersionMessage(1, resp.message || "Saved");
					refreshAfterCreate();
				} else {
					showSubjectVersionMessage(0, (resp && resp.message) || "Failed");
				}
			},
			error: function () {
				showSubjectVersionMessage(0, "Failed");
			},
			complete: function () {
				button.prop("disabled", false);
			},
		});
	}

	$(document).ready(function () {
		$("#versionStandardId").on("change", loadBaseSubjects);
		$("#versionCourseProId").on("change", loadBaseSubjects);
		$("#versionSourceSubjectId").on("change", onSelectBaseSubject);
		$("#createSubjectVersionBtn").on("click", createVersion);
		$("#subjectVersionPrev").on("click", function () {
			versionPage--;
			renderVersions();
		});
		$("#subjectVersionNext").on("click", function () {
			versionPage++;
			renderVersions();
		});
		$("#versionCreatedDate").on("change", loadVersions);
		$("#versionAllDates").on("click", function () {
			$("#versionCreatedDate").val("");
			loadVersions();
		});
		loadBaseSubjects();
		selectToday();
		loadVersions();
	});
})();
