(function () {
	function toInt(value) {
		var n = parseInt(value, 10);
		return isNaN(n) ? 0 : n;
	}

	function apiUrl(path) {
		return CONTEXT_PATH + UNIQUEUUID + "/dashboard/" + path;
	}

	function showSubjectMessage(type, message) {
		if (typeof showMessageTheme2 === "function") {
			showMessageTheme2(type, message, "", true);
		} else if (typeof showMessage === "function") {
			showMessage(type === 0, message, "", true);
		} else {
			alert(message);
		}
	}

	window.callSubjectModal = function (subjectId) {
		var standardId = 0;
		if (subjectId !== "" && subjectId !== undefined && subjectId !== null) {
			callDashboardPageSchool(
				moduleId,
				"edit-subjectB2C",
				"editCourseDiv",
				"?moduleId=" + moduleId + "&controlType=edit&subjectId=" + subjectId + "&standardId=" + standardId
			);
		} else {
			callDashboardPageSchool(
				moduleId,
				"edit-subjectB2C",
				"editCourseDiv",
				"?moduleId=" + moduleId + "&controlType=add&subjectId=0&standardId=" + standardId
			);
		}
	};

	function initSubjectListing() {
		var table = $("#subjectsList").DataTable({
			stateSave: true,
			processing: true,
			serverSide: true,
			pagingType: "full",
			searching: true,
			pageLength: 10,
			ajax: {
				async: false,
				url: apiUrl("manage-subject-content-1") + "?moduleId=" + moduleId,
				data: function () {},
			},
			fnRowCallback: function (nRow, aData) {
				if (aData["courseType"]) {
					$(nRow).find("td:eq(4)").css("text-align", "center");
				}
			},
			columns: [
				{ data: "sno", name: "sno", title: "S.No" },
				{ data: "courseProviderName", name: "courseProviderName", title: "LMS Platform" },
				{ data: "courseName", name: "courseName", title: "Subject Category" },
				{ data: "subjectName", name: "subjectName", title: "Subject Name" },
				{ data: "standardName", name: "standardName", title: "Grade" },
				{ data: "courseType", name: "courseType", title: "Subject Type" },
				{ data: "duration", name: "duration", title: "Duration(In Months)" },
				{ data: "costAnnual", name: "costAnnual", title: "Annual Cost" },
				{ data: "action", name: "action", title: "Action" },
			],
			drawCallback: function () {
				this.api().state.clear();
			},
		});

		$("#subjectsList").on("page.dt", function () {
			table.responsive.recalc();
		});
		$("#subjectsList").dataTable().fnSetFilteringEnterPress();
	}

	function renderBaseSubjects(select, list) {
		select.empty();
		select.append($("<option>").val("0").text("Select Subject"));
		for (var i = 0; i < list.length; i++) {
			var item = list[i];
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
			return;
		}
		$("#versionPid").val(baseSubjectId);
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
			showSubjectMessage(0, "Please select a base subject");
			return;
		}
		if (!standardId) {
			showSubjectMessage(0, "Please select grade");
			return;
		}
		if (!courseProId) {
			showSubjectMessage(0, "COURSE_PRO_ID is required");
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
					showSubjectMessage(1, resp.message || "Saved");
					if ($.fn.DataTable.isDataTable("#subjectsList")) {
						$("#subjectsList").DataTable().ajax.reload(null, false);
					}
				} else {
					showSubjectMessage(0, (resp && resp.message) || "Failed");
				}
			},
			error: function () {
				showSubjectMessage(0, "Failed");
			},
		});
	}

	function bindEvents() {
		$("#addSubjectBtn").on("click", function () {
			window.callSubjectModal("");
		});
		$("#versionStandardId").on("change", loadBaseSubjects);
		$("#versionCourseProId").on("change", loadBaseSubjects);
		$("#versionSourceSubjectId").on("change", onSelectBaseSubject);
		$("#createSubjectVersionBtn").on("click", createVersion);
	}

	$(document).ready(function () {
		initSubjectListing();
		bindEvents();
		loadBaseSubjects();
	});
})();
