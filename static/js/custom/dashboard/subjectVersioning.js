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
	var baseSubjectsRequest = 0;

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
		var request = ++baseSubjectsRequest;
		// The subject of the previous grade must not stay selected or filled in
		renderBaseSubjects($("#versionSourceSubjectId"), []);
		onSelectBaseSubject();
		if (!standardId || !courseProId) {
			return;
		}

		$.ajax({
			type: "GET",
			url: apiUrl("subject-version/base-subjects"),
			data: { standardId: standardId, courseProId: courseProId },
			success: function (data) {
				// A slower reply for a grade that is no longer selected
				if (request !== baseSubjectsRequest) {
					return;
				}
				var list = [];
				try {
					list = typeof data === "string" ? JSON.parse(data) : data;
				} catch (e) {
					list = [];
				}
				renderBaseSubjects($("#versionSourceSubjectId"), list);
			},
		});
	}

	function onSelectBaseSubject() {
		var baseSubjectId = toInt($("#versionSourceSubjectId").val());
		// Empty when the subject has no value, so nothing of the previous subject is left
		var base = baseSubjectsById[baseSubjectId] || {};
		$("#versionPid").val(base.pid || baseSubjectId || "");
		$("#versionCourseId").val(base.courseId || "");
		$("#versionFullTimeCourseId").val(base.fullTimeCourseId || "");
		$("#versionSubjectName").val(base.subjectName || "");
		$("#versionSubjectCode").val(computeNextVersionCode(base.subjectCode));
	}

	var VERSION_PAGE_SIZE = 5;
	var createdVersions = [];
	var versionPage = 0;

	function versionTableMessage(text) {
		$("#subjectVersionTable tbody").html($("<tr>").append($("<td class='text-center'>").attr("colspan", $("#subjectVersionTable th").length).text(text)));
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
			[item.subjectName, grade, item.previousSubjectCode, item.subjectCode, item.fullTimeCourseId, item.createdBy, item.createdDate]
				.forEach(function (value) {
					row.append($("<td>").text(value || "-"));
				});
			if (mayEditVersions()) {
				row.append($("<td>").append($("<button type='button' class='btn btn-sm btn-info'>").text("Edit")
					.attr("aria-label", "Edit " + (item.subjectCode || item.subjectName))
					.on("click", function () { openVersionEdit(item.subjectId); })));
			}
			body.append(row);
		});
		$("#subjectVersionCount").text((start + 1) + "-" + end + " of " + total);
		$("#subjectVersionPrev").prop("disabled", versionPage === 0);
		$("#subjectVersionNext").prop("disabled", end >= total);
		$("#subjectVersionPager").toggle(total > VERSION_PAGE_SIZE);
	}

	/** The page has the column only for users who may change versions */
	function mayEditVersions() {
		return $("#subjectVersionTable th").length > 7;
	}

	// [field of the server, label, column of SUBJECT, kind]. "fixed" is only shown.
	var VERSION_FIELDS = [
		["Subject", [
			["subjectName", "Subject Name", "NAME"],
			["titile", "Title", "TITILE"],
			["subjectCode", "Subject Code", "SUBJECT_CODE"],
			["standardId", "Grade", "STANDARD_ID", "grade"],
			["courseProviderId", "Course Provider", "COURSE_PRO_ID", "provider"],
			["courseType", "Course Type", "COURSE_TYPE", "courseType"],
			["isCompulsary", "Mandatory Subject", "IS_COMPULSARY", "yesNo"],
			["subjectCredit", "Credit", "SUBJECT_CREDIT"],
			["duration", "Duration", "DURATION"]
		]],
		["Course IDs", [
			["fullTimeCourseId", "Full Time Course ID (LMS)", "FULL_TIME_COURSE_ID"],
			["courseId", "Course ID", "COURSE_ID"],
			["parentId", "PID", "PID"],
			["creditRecoverCourseId", "Credit Recovery Course ID", "CREDIT_RECOVER_COURSE_ID"],
			["advancePlacementCourseId", "Advanced Placement Course ID", "ADV_PLACEMENT_COURSE_ID"],
			["selfPid", "Self PID", "SELF_PID"],
			["externalId", "External ID", "EXTERNAL_ID"]
		]],
		["Cost", [
			["costAnnual", "Annual", "COST"],
			["costNineMonth", "9 Months", "COST_9_MONTH"],
			["costSixMonth", "6 Months", "COST_6_MONTH"],
			["costThreeMonth", "3 Months", "COST_3_MONTH"]
		]],
		["More details", [
			["startDate", "Start Date", "START_DATE", "date"],
			["endDate", "End Date", "END_DATE", "date"],
			["term", "Term", "TERM"],
			["days", "Days", "DAYS"],
			["seq", "Order in the list", "SEQ"],
			["subjectHint", "Hint", "SUBJECT_HINT"],
			["forGrade", "For Grades", "FOR_GRADE"],
			["suffix", "Suffix", "SUFFIX"],
			["derivative", "Derivative", "DERIVATIVE"],
			["type", "Type", "TYPE"],
			["subjectIcon", "Icon", "SUBJECT_ICON"]
		]],
		["Text for students", [
			["requirement", "Requirement", "REQUIREMENT", "html"],
			["optional", "Optional", "OPTIONAL", "html"],
			["additional", "Additional", "ADDITIONAL", "html"],
			["materialRequired", "Material Required", "MATERIAL_REQUIRED", "html"]
		]],
		["Set by the system (cannot be changed)", [
			["subjectId", "Subject ID", "SUBJECT_ID", "fixed"],
			["newParentId", "Parent ID", "PARENT_ID", "fixed"],
			["schoolId", "School ID", "SCHOOL_ID", "fixed"],
			["uuid", "UUID", "UUID", "fixed"],
			["entityName", "Entity", "ENTITY_NAME", "fixed"],
			["courseElgblFor", "Eligible For", "COURSE_ELIGIBLE_FOR", "fixed"],
			["mode", "Mode", "MODE", "fixed"],
			["status", "Status", "STATUS", "fixed"],
			["active", "Active", "ACTIVE", "fixed"],
			["deleted", "Deleted", "DELETED", "fixed"],
			["createdBy", "Created By", "CREATED_BY", "fixed"],
			["createdDate", "Created On", "CREATED_DATE", "fixed"],
			["lastUpdatedBy", "Last Changed By", "LAST_UPDATED_BY", "fixed"],
			["lastUpdatedDate", "Last Changed On", "LAST_UPDATED_DATE", "fixed"]
		]]
	];
	var editedVersion = null;

	function versionSelect(options, value) {
		var select = $("<select>");
		options.forEach(function (option) {
			select.append($("<option>").val(option[0]).text(option[1]));
		});
		// A value the list does not know must not be changed by opening the popup
		if (!options.some(function (option) { return option[0] === value; })) {
			select.prepend($("<option>").val(value).text(value || "Please select"));
		}
		return select;
	}

	function optionsOf(selectId) {
		return $(selectId + " option").map(function () {
			return [[this.value, $(this).text().trim()]];
		}).get().filter(function (option) { return option[0] !== "0"; });
	}

	function versionInput(field, version) {
		var value = version.values[field[0]] || "";
		var kind = field[3];
		var input;
		if (kind === "grade") {
			input = versionSelect(optionsOf("#versionStandardId"), value);
		} else if (kind === "provider") {
			input = versionSelect(optionsOf("#versionCourseProId"), value);
		} else if (kind === "courseType") {
			input = versionSelect(["FT", "CR", "AP", "ADV", "CTE"].map(function (type) { return [type, type]; }), value);
		} else if (kind === "yesNo") {
			input = versionSelect([["1", "Yes"], ["0", "No"]], value);
		} else if (kind === "html") {
			input = $("<textarea rows='3' maxlength='1000'>");
		} else {
			input = $("<input>").attr("type", kind === "date" ? "date" : "text");
		}
		// Students would keep a subject of another grade
		var locked = version.students > 0 && (kind === "grade" || kind === "provider");
		return input.addClass("form-control").attr({ id: "versionEdit_" + field[0], "data-field": field[0] })
			.val(value).prop("disabled", kind === "fixed" || locked);
	}

	function versionEditNote(version) {
		var notes = [];
		if (version.students) {
			notes.push(version.students + (version.students === 1 ? " student has" : " students have")
				+ " this subject, so its grade and course provider cannot be changed.");
		}
		if (version.classCopies) {
			notes.push("It has " + version.classCopies + (version.classCopies === 1 ? " class copy" : " class copies")
				+ " (like K8-ORG01). Code, Course ID, type, credit, duration, cost and texts are changed there too. "
				+ "Names and Full Time Course IDs of the class copies stay as they are.");
		}
		return notes.join(" ");
	}

	function showVersionEdit(version) {
		editedVersion = version;
		var body = $("#subjectVersionEditFields").empty();
		var note = versionEditNote(version);
		if (note) {
			body.append($("<p class='version-help'>").text(note));
		}
		VERSION_FIELDS.forEach(function (group) {
			body.append($("<h5>").text(group[0]));
			var row = $("<div class='row'>").appendTo(body);
			group[1].forEach(function (field) {
				row.append($("<div class='version-field'>").addClass(field[3] === "html" ? "col-md-6" : "col-md-4 col-sm-6")
					.append($("<label>").attr("for", "versionEdit_" + field[0]).text(field[1])
						.append($("<span class='version-column'>").text(field[2])))
					.append(versionInput(field, version))
					.append($("<div class='version-error' role='alert'>")));
			});
		});
		$("#subjectVersionEditTitle").text("Edit " + version.values.subjectCode);
		$("#subjectVersionEditError").text("");
		$("#subjectVersionEditModal").modal("show");
		body.scrollTop(0);
	}

	function openVersionEdit(subjectId) {
		$.ajax({
			type: "GET",
			url: apiUrl("subject-version/edit"),
			data: { moduleId: $("#subjectVersionTable").data("module-id"), subjectId: subjectId },
			success: function (data) {
				if (data.status === "1") {
					showVersionEdit(data);
				} else {
					showSubjectVersionMessage(0, data.message || "Could not open the version");
				}
			},
			error: function () {
				showSubjectVersionMessage(0, "Could not open the version");
			},
		});
	}

	function changedVersionFields() {
		var changes = {};
		$("#subjectVersionEditFields [data-field]:not(:disabled)").each(function () {
			var field = $(this).data("field");
			var value = $.trim($(this).val());
			// A text box writes every line break as \n
			if (value !== $.trim((editedVersion.values[field] || "").replace(/\r\n?/g, "\n"))) {
				changes[field] = value;
			}
		});
		return changes;
	}

	function showVersionEditError(field, message) {
		var input = field ? $("#versionEdit_" + field) : $();
		if (input.length) {
			input.siblings(".version-error").text(message);
			$("#subjectVersionEditError").text("Nothing is saved. Please check the marked field.");
			input[0].scrollIntoView({ block: "center" });
			input.focus();
		} else {
			$("#subjectVersionEditError").text(message);
		}
	}

	function saveVersionEdit() {
		$("#subjectVersionEditModal .version-error").text("");
		var changes = changedVersionFields();
		if ($.isEmptyObject(changes)) {
			showVersionEditError("", "Nothing is changed yet.");
			return;
		}
		var button = $("#subjectVersionEditSave").prop("disabled", true).text("Saving...");
		$.ajax({
			type: "POST",
			url: apiUrl("subject-version/update") + "?" + $.param({
				moduleId: $("#subjectVersionTable").data("module-id"), subjectId: editedVersion.values.subjectId
			}),
			contentType: "application/json",
			data: JSON.stringify(changes),
			success: function (data) {
				if (data.status !== "1") {
					showVersionEditError(data.field, data.message || "The changes are not saved. Please try again.");
					return;
				}
				$("#subjectVersionEditModal").modal("hide");
				showSubjectVersionMessage(1, "Changes saved" + (data.classCopies ? ", also in " + data.classCopies
					+ (data.classCopies === 1 ? " class copy" : " class copies") : ""));
				loadBaseSubjects();
				loadVersions(versionPage);
			},
			error: function () {
				showVersionEditError("", "The changes are not saved. Please try again.");
			},
			complete: function () {
				button.prop("disabled", false).text("Save Changes");
			},
		});
	}

	function selectToday() {
		var now = new Date();
		var pad = function (n) { return (n < 10 ? "0" : "") + n; };
		$("#versionCreatedDate").val(now.getFullYear() + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate()));
	}

	function loadVersions(page) {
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
				// After an edit the same page is shown again
				versionPage = Math.min(page || 0, Math.max(0, Math.ceil(createdVersions.length / VERSION_PAGE_SIZE) - 1));
				renderVersions();
			},
			error: function () {
				versionTableMessage("Could not load the versions");
			},
		});
	}

	/** The old subject is gone from the dropdown now, so start again with the same grade. */
	function refreshAfterCreate() {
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
			url: apiUrl("subject-version/clone") + "?" + $.param({ moduleId: $("#subjectVersionTable").data("module-id") }),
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
		$("#versionCreatedDate").on("change", function () { loadVersions(); });
		$("#subjectVersionEditSave").on("click", saveVersionEdit);
		$("#versionAllDates").on("click", function () {
			$("#versionCreatedDate").val("");
			loadVersions();
		});
		loadBaseSubjects();
		selectToday();
		loadVersions();
	});
})();
