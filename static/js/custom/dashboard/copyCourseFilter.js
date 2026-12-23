(function () {
	function apiUrl(path) {
		return CONTEXT_PATH + UNIQUEUUID + "/dashboard/" + path;
	}

	function showCopyCourseMessage(type, message) {
		if (typeof showMessageTheme2 === "function") {
			showMessageTheme2(type, message, "", true);
		} else if (typeof showMessage === "function") {
			showMessage(type === 0, message);
		} else {
			alert(message);
		}
	}

	function getFirstValue(value) {
		if (Array.isArray(value)) {
			return value.length > 0 ? value[0] : "";
		}
		return value || "";
	}

	function getValueList(value) {
		if (Array.isArray(value)) {
			return value.filter(function (item) {
				return item !== null && item !== undefined && String(item).trim() !== "";
			});
		}
		if (value === null || value === undefined || value === "") {
			return [];
		}
		return [value];
	}

	function normalizeText(value) {
		return value === null || value === undefined ? "" : String(value);
	}

	function escapeHtml(value) {
		return normalizeText(value)
			.replace(/&/g, "&amp;")
			.replace(/</g, "&lt;")
			.replace(/>/g, "&gt;")
			.replace(/"/g, "&quot;")
			.replace(/'/g, "&#39;");
	}

	function resetSelect(select, placeholder) {
		select.empty();
		select.append($("<option>").val("").text(placeholder));
	}

	function populateSelect(select, list, placeholder) {
		resetSelect(select, placeholder);
		if (!list || !list.length) {
			return;
		}
		$.each(list, function (index, item) {
			var value = item.key !== undefined && item.key !== null ? item.key : "";
			var label = item.value !== undefined && item.value !== null ? item.value : "";
			select.append($("<option>").val(value).text(label));
		});
	}

	function getRequestPayload(formId) {
		return {
			authentication: {
				hash: getHash(),
				schoolId: SCHOOL_ID,
				schoolUUID: SCHOOL_UUID,
				userType: "SCHOOL",
				userId: $("#" + formId + " #userId").val() || $("#userId").val(),
			},
		};
	}

	function getFilterDTO(formId, controlType) {
		var dto = {};
		dto.gradeId = getValueList($("#" + formId + " #gradeDropDown").val());
		dto.lmsPlatform = getValueList($("#" + formId + " #lmsPlatform").val());
		dto.categoryName = getValueList($("#" + formId + " #categoryName").val());
		dto.courseType = getValueList($("#" + formId + " #courseType").val());
		dto.lmsCourseType = $("#" + formId + " #lmsCourseType").val() || "";
		dto.courseStatus = $("#" + formId + " #courseStatus").val() || "";
		dto.syncedLms = $("#" + formId + " #SyncedLms").val() || "";
		dto.courseName = ($("#" + formId + " #courseName").val() || "").trim();
		dto.lmsCourseId = ($("#" + formId + " #lmsCourseId").val() || "")
			.split(",")
			.map(function (item) {
				return item.trim();
			})
			.filter(function (item) {
				return item !== "";
			});
		dto.controlType = controlType || "SEARCH";
		dto.sortBy = "name";
		dto.orderBy = "ASC";
		dto.startPosition = "0";
		dto.numberOfRecords = ($("#" + formId + " #numberOfRecords").val() || "25").trim();
		dto.schoolId = SCHOOL_ID;
		dto.schoolUUID = SCHOOL_UUID;
		return dto;
	}

	function renderCopyCourseTable(list) {
		var tbody = $("#copyCourseTable tbody");
		tbody.empty();
		$("#selectallrow").prop("checked", false);

		if (!list || !list.length) {
			tbody.append(
				'<tr><td colspan="10" class="text-center text-muted">No records found. Use the filters and click Search.</td></tr>'
			);
			return;
		}

		$.each(list, function (index, item) {
			var subjectId = item.subjectId || "";
			var subjectType = normalizeText(item.parentsId);
			var lmsCourseId = normalizeText(item.lmsCourseId);
			var syncedStatus = normalizeText(item.syncedStatus);
			var courseType = normalizeText(item.courseType);
			var requirement = normalizeText(item.requirement);
			var optional = normalizeText(item.optional);
			var additional = normalizeText(item.additional);
			var materialRequired = normalizeText(item.materialRequired);
			var hasCatalog =
				requirement !== "" || optional !== "" || additional !== "" || materialRequired !== "";
			var actionHtml = hasCatalog
				? '<a href="javascript:void(0);" onclick="return showSubjectCatalog(\'' +
				  subjectId +
				  '\',\'' +
				  escapeHtml(courseType) +
				  '\');"><i class="fa fa-book"></i></a>'
				: "";
			var lmsInfo = "<div>" + escapeHtml(lmsCourseId || "--") + "</div>";
			if (syncedStatus) {
				lmsInfo += '<div class="small text-muted">' + escapeHtml(syncedStatus) + "</div>";
			}
			var row =
				"<tr>" +
				'<td><input type="checkbox" class="copy-subject-select" value="' +
				escapeHtml(subjectId) +
				'"></td>' +
				"<td>" +
				escapeHtml(item.sno || index + 1) +
				"</td>" +
				"<td>" +
				escapeHtml(item.courseProviderName || "--") +
				"</td>" +
				"<td>" +
				escapeHtml(item.standardName || "--") +
				"</td>" +
				"<td>" +
				escapeHtml(item.courseName || "--") +
				"</td>" +
				"<td>" +
				escapeHtml(subjectType || "--") +
				"</td>" +
				"<td>" +
				escapeHtml(courseType || "--") +
				"</td>" +
				"<td>" +
				escapeHtml(item.subjectName || "--") +
				"</td>" +
				"<td>" +
				lmsInfo +
				"</td>" +
				"<td>" +
				actionHtml +
				"</td>" +
				"</tr>";
			tbody.append(row);
		});
	}

	function clearCopyCourseTable() {
		var tbody = $("#copyCourseTable tbody");
		if (tbody.length === 0) {
			return;
		}
		tbody.html(
			'<tr><td colspan="10" class="text-center text-muted">Use the filters and click Search to load subjects.</td></tr>'
		);
		$("#selectallrow").prop("checked", false);
	}

	function refreshCategoryNames() {
		var gradeId = getFirstValue($("#gradeDropDown").val());
		var providerId = getFirstValue($("#lmsPlatform").val());
		var courseType = $("#courseType").val() || "";
		resetSelect($("#categoryName"), "Select Category Name");

		if (!gradeId || !providerId) {
			return;
		}

		$.ajax({
			type: "POST",
			contentType: "application/json",
			url: getURLForCommon("masters"),
			data: JSON.stringify(
				getRequestForMaster("studentFilter", "ALL-CATEGORY-NAME-LIST", gradeId, providerId, courseType)
			),
			dataType: "json",
			cache: false,
			timeout: 600000,
			success: function (data) {
				if (data.status === "0" || data.status === "2") {
					showCopyCourseMessage(0, data.message || "Failed to load category names");
					return;
				}
				populateSelect(
					$("#categoryName"),
					(data.mastersData && data.mastersData.courseList) || [],
					"Select Category Name"
				);
			},
			error: function () {
				showCopyCourseMessage(0, "Failed to load category names");
			},
		});
	}

	function loadStandards() {
		$.ajax({
			type: "POST",
			contentType: "application/json",
			url: getURLForCommon("masters"),
			data: JSON.stringify(getRequestForMaster("studentFilter", "ALL-STANDARD-LIST", "")),
			dataType: "json",
			cache: false,
			timeout: 600000,
			success: function (data) {
				if (data.status === "0" || data.status === "2") {
					return;
				}
				populateSelect($("#gradeDropDown"), (data.mastersData && data.mastersData.standards) || [], "Select Grade");
			},
			error: function () {},
		});
	}

	function loadCourseProviders() {
		$.ajax({
			type: "POST",
			contentType: "application/json",
			url: getURLForCommon("masters"),
			data: JSON.stringify(getRequestForMaster("studentFilter", "ALL-COURSE-PROVIDER-LIST", "")),
			dataType: "json",
			cache: false,
			timeout: 600000,
			success: function (data) {
				if (data.status === "0" || data.status === "2") {
					return;
				}
				populateSelect(
					$("#lmsPlatform"),
					(data.mastersData && data.mastersData.courseList) || [],
					"Select LMS Platform"
				);
			},
			error: function () {},
		});
	}

	function validateSearchFilters(formId) {
		if (!getFirstValue($("#" + formId + " #lmsPlatform").val())) {
			showCopyCourseMessage(0, "Please select LMS platform");
			return false;
		}
		if (!getFirstValue($("#" + formId + " #gradeDropDown").val())) {
			showCopyCourseMessage(0, "Please select grade");
			return false;
		}
		if (!getFirstValue($("#" + formId + " #categoryName").val())) {
			showCopyCourseMessage(0, "Please select category name");
			return false;
		}
		return true;
	}

	window.callCategoryNameList = function (formId) {
		refreshCategoryNames();
		clearCopyCourseTable();
	};

	window.callCourseProviderList = function () {
		loadCourseProviders();
	};

	window.callAllStandardList = function () {
		loadStandards();
	};

	window.resetCourseSearchFilter = function (formId) {
		document.getElementById(formId).reset();
		$("#" + formId + " select").val("").trigger("change");
		$("#" + formId + " #numberOfRecords").val("25");
		$("#" + formId + " #externalId").val("or--" + ($("#" + formId + " #suffix").val() || ""));
		resetSelect($("#categoryName"), "Select Category Name");
		clearCopyCourseTable();
		return false;
	};

	window.advanceCourseSearchFilter = function (formId) {
		if (!validateSearchFilters(formId)) {
			return false;
		}

		var request = getRequestPayload(formId);
		request.filterAndCopyCourseDTO = getFilterDTO(formId, "SEARCH");

		$.ajax({
			type: "POST",
			contentType: "application/json",
			url: apiUrl("filter-copy-course-content"),
			data: JSON.stringify(request),
			dataType: "json",
			cache: false,
			timeout: 600000,
			success: function (data) {
				if (data.status === "0" || data.status === "2") {
					showCopyCourseMessage(0, data.message || "Failed");
					clearCopyCourseTable();
					return;
				}
				renderCopyCourseTable(data.subjectListB2CInfoDTO || []);
			},
			error: function () {
				showCopyCourseMessage(0, "Failed");
			},
		});
		return false;
	};

	window.copySelectedCourse = function (formId, tableId, controlType) {
		var selectedIds = [];
		$("#" + tableId + " tbody .copy-subject-select:checked").each(function () {
			selectedIds.push($(this).val());
		});

		if (!selectedIds.length) {
			showCopyCourseMessage(0, "Please select at least one subject");
			return false;
		}

		var suffixNo = ($("#" + formId + " #suffixNo").val() || "").trim();
		var type = $("#" + formId + " #type").val() || "";
		var externalId = ($("#" + formId + " #externalId").val() || "").trim();
		if (controlType !== "SYNC" && !suffixNo) {
			showCopyCourseMessage(0, "Please enter suffix no.");
			return false;
		}
		if (controlType !== "SYNC" && !type) {
			showCopyCourseMessage(0, "Please select type");
			return false;
		}

		var request = getRequestPayload(formId);
		request.requestData = {
			filterAndCopyCourseDTO: {
				copySubjectIds: selectedIds.join(","),
				derivative: $("#" + formId + " #derivative").val() || "",
				suffix: $("#" + formId + " #suffix").val() || "",
				suffixNo: suffixNo,
				externalId: externalId,
				type: type,
				term: $("#" + formId + " #term").val() || "",
				daysCount: $("#" + formId + " #daysCount").val() || "",
				startDate: $("#" + formId + " #startDate").val() || "",
				endDate: $("#" + formId + " #endDate").val() || "",
				controlType: controlType,
				lmsPlatform: getValueList($("#" + formId + " #lmsPlatform").val()),
				schoolId: SCHOOL_ID,
			},
		};

		$.ajax({
			type: "POST",
			contentType: "application/json",
			url: apiUrl("copy-course"),
			data: JSON.stringify(request),
			dataType: "json",
			cache: false,
			timeout: 600000,
			success: function (data) {
				if (data.status === "0" || data.status === "2") {
					showCopyCourseMessage(0, data.message || "Failed");
					return;
				}
				showCopyCourseMessage(1, data.message || "Saved");
				advanceCourseSearchFilter("studentFilter");
			},
			error: function () {
				showCopyCourseMessage(0, "Failed");
			},
		});
		return false;
	};

	$(document).ready(function () {
		clearCopyCourseTable();

		$("#lmsPlatform").on("change", function () {
			refreshCategoryNames();
			clearCopyCourseTable();
		});
		$("#gradeDropDown").on("change", function () {
			refreshCategoryNames();
			clearCopyCourseTable();
		});
		$("#courseType").on("change", function () {
			refreshCategoryNames();
			clearCopyCourseTable();
		});
		$("#selectallrow").on("change", function () {
			$("#copyCourseTable tbody .copy-subject-select").prop("checked", $(this).is(":checked"));
		});
	});

	window.clearCopyCourseTable = clearCopyCourseTable;
})();
