var bookUploadState = {
  sessionId: '',
  courseCode: '',
  courseName: '',
  totalPages: 0,
  currentStep: 1,
  lessons: [],
  domainId: 1,
  pdfUploaded: false,
  lessonsSaved: false,
  sourceCourseId: null,
  domain2CourseId: null,
  domain5CourseId: null
};

var bookUploadDraftSaveTimer = null;
var bookUploadDraftSaving = false;
var bookUploadResumingDraft = false;
var bookUploadDrafts = [];
var bookUploadResultsCache = [];

var BOOK_UPLOAD_STEP_LABELS = {
  1: 'Course Info',
  2: 'Upload PDF',
  3: 'Define Lessons',
  4: 'Lesson Videos',
  5: 'Preview & Upload'
};

var LESSON_TYPES = [
  {code: 'C', label: 'Cover'},
  {code: 'P', label: 'Preface'},
  {code: 'I', label: 'Table of Content'},
  {code: 'H', label: 'Header'},
  {code: 'L', label: 'Lesson'},
  {code: 'Q', label: 'Question & Answer'},
  {code: 'T', label: 'Test Paper'},
  {code: 'O', label: 'Cyber Olympiad'},
  {code: 'W', label: 'Project Work'},
  {code: 'R', label: 'Recap'},
  {code: 'A', label: 'Activity'},
  {code: 'G', label: 'General'},
  {code: 'B', label: 'Blank'}
];

function getLessonTypeLabel(code) {
  var match = LESSON_TYPES.find(function(t) { return t.code === code; });
  return match ? match.label : code;
}

function getLessonTypeIcon(code) {
  var icons = {
    'C': 'fa-book', 'P': 'fa-file-text', 'I': 'fa-list-ol', 'H': 'fa-bookmark',
    'L': 'fa-graduation-cap', 'Q': 'fa-question-circle', 'T': 'fa-pencil-square',
    'O': 'fa-trophy', 'W': 'fa-briefcase', 'R': 'fa-refresh',
    'A': 'fa-puzzle-piece', 'G': 'fa-cog', 'B': 'fa-file-o'
  };
  return icons[code] || 'fa-file';
}

function getBookUploadApiUrl(endpoint) {
  return BASE_URL + API_VERSION + 'book-upload/' + endpoint;
}

// ===================== MAIN RENDER =====================

function getUploadBookContent() {
  var html =
    '<div class="main-card mb-3 card">'
      + '<div class="card-header d-flex align-items-center" style="padding:14px 18px;background:#001173;color:#ffffff;border-bottom:0;">'
        + '<div class="mr-3" style="font-size:22px;line-height:1;color:#ffffff;">'
          + '<i class="fa fa-cloud-upload"></i>'
        + '</div>'
        + '<div>'
          + '<h5 class="modal-title mb-0" style="font-weight:600;color:#ffffff;">Upload Books</h5>'
          + '<div style="font-size:13px;opacity:.95;color:#ffffff;">Upload and manage course books</div>'
        + '</div>'
      + '</div>'
      + '<div class="card-body">'
        + '<div id="bookUploadDraftsSection" class="mb-4">'
          + '<div class="d-flex justify-content-between align-items-center mb-2">'
            + '<h6 class="mb-0"><i class="fa fa-file-text-o"></i> Saved Drafts</h6>'
            + '<button class="btn btn-sm btn-outline-primary" onclick="startNewBookUpload();">'
              + '<i class="fa fa-plus"></i> New Upload</button>'
          + '</div>'
          + '<div id="bookUploadDraftsList"><div class="text-muted" style="font-size:13px;">Loading drafts...</div></div>'
        + '</div>'
        + '<div id="bookUploadResultsSection" class="mb-4">'
          + '<h6 class="mb-2"><i class="fa fa-history"></i> Upload History</h6>'
          + '<div id="bookUploadResultsList"><div class="text-muted" style="font-size:13px;">Loading upload history...</div></div>'
        + '</div>'
        + '<hr class="mb-4"/>'
        + '<div id="bookUploadWizardSection">'
        + getWizardStepsBar()
        + '<div id="wizardStep1Container"></div>'
        + '<div id="wizardStep2Container" style="display:none;"></div>'
        + '<div id="wizardStep3Container" style="display:none;"></div>'
        + '<div id="wizardStep4Container" style="display:none;"></div>'
        + '<div id="wizardStep5Container" style="display:none;"></div>'
        + '</div>'
      + '</div>'
    + '</div>';
  return html;
}

var WIZARD_STEPS_CSS =
  '.book-steps{display:flex;list-style:none;margin:0 0 24px;padding:20px 8px 16px;background:#f8f9fc;border:1px solid #e3e7f0;border-radius:8px;}'
  + '.book-steps li{position:relative;flex:1 1 0;min-width:0;padding:0 4px;text-align:center;list-style:none;}'
  // The line runs from the previous circle to this one
  + '.book-steps li+li:before{content:"";position:absolute;top:19px;right:calc(50% + 26px);left:calc(-50% + 26px);height:3px;border-radius:2px;background:#d5dae5;transition:background-color .25s ease;}'
  + '.book-steps .book-step-dot{display:flex;align-items:center;justify-content:center;width:40px;height:40px;margin:0 auto 8px;border:2px solid #8a93a6;border-radius:50%;background:#fff;color:#59627a;font-size:16px;font-weight:700;transition:background-color .25s ease,border-color .25s ease,box-shadow .25s ease;}'
  + '.book-steps .book-step-label{font-size:14px;line-height:1.3;color:#59627a;}'
  + '.book-steps .book-step-status{font-size:12px;line-height:1.4;color:#59627a;}'
  + '.book-steps li.is-done:before,.book-steps li.is-current:before{background:#1e7e34;}'
  + '.book-steps li.is-done .book-step-dot{border-color:#1e7e34;background:#1e7e34;color:#fff;}'
  + '.book-steps li.is-done .book-step-status{color:#1e7e34;}'
  + '.book-steps li.is-current .book-step-dot{border-color:#001173;background:#001173;color:#fff;box-shadow:0 0 0 4px rgba(0,17,115,.15);}'
  + '.book-steps li.is-current .book-step-label{color:#001173;font-weight:700;}'
  + '.book-steps li.is-current .book-step-status{color:#001173;}'
  + '@media (max-width:600px){.book-steps{padding:16px 4px 12px;}.book-steps .book-step-label{font-size:12px;}.book-steps .book-step-status{display:none;}}'
  + '@media (prefers-reduced-motion:reduce){.book-steps li:before,.book-steps .book-step-dot{transition:none!important;}}';

function getWizardStepsBar() {
  var html = '<style>' + WIZARD_STEPS_CSS + '</style><ol class="book-steps" aria-label="Upload steps">';
  for (var i = 1; i <= 5; i++) {
    html += '<li id="wizStep' + i + '">'
      + '<div class="book-step-dot" aria-hidden="true">' + i + '</div>'
      + '<div class="book-step-label">' + escapeHtml(BOOK_UPLOAD_STEP_LABELS[i]) + '</div>'
      + '<div class="book-step-status"></div>'
    + '</li>';
  }
  return html + '</ol>';
}

function updateWizardStepsBar() {
  var step = bookUploadState.currentStep;
  for (var i = 1; i <= 5; i++) {
    // The last step is only finished once the book is in the LMS
    var done = i < step || (i === 5 && step === 5 && bookUploadState.uploadDone === true);
    var current = i === step && !done;
    var el = $('#wizStep' + i);
    el.toggleClass('is-done', done).toggleClass('is-current', current);
    if (i === step) {
      el.attr('aria-current', 'step');
    } else {
      el.removeAttr('aria-current');
    }
    el.find('.book-step-dot').html(done ? '<i class="fa fa-check"></i>' : String(i));
    el.find('.book-step-status').text(done ? 'Completed' : (current ? 'In progress' : 'Pending'));
  }
}

function showStep(step) {
  bookUploadState.currentStep = step;
  if (!bookUploadResumingDraft) {
    scheduleBookUploadDraftSave();
  }
  for (var i = 1; i <= 5; i++) {
    $('#wizardStep' + i + 'Container').toggle(i === step);
  }
  updateWizardStepsBar();
}

function initUploadBookWizard() {
  buildStep1();
  buildStep2();
  showStep(1);
  loadBookUploadDraftsList();
  loadBookUploadResultsList();
}

function startNewBookUpload() {
  resetWizard();
  loadBookUploadDraftsList();
  loadBookUploadResultsList();
}

function resetWizard() {
  bookUploadResumingDraft = false;
  bookUploadState = {
    sessionId: '', courseCode: '', courseName: '', totalPages: 0,
    currentStep: 1, lessons: [], domainId: 1, pdfUploaded: false, lessonsSaved: false,
    sourceCourseId: null, domain2CourseId: null, domain5CourseId: null
  };
  buildStep1();
  buildStep2();
  $('#wizardStep3Container').empty();
  $('#wizardStep4Container').empty();
  $('#wizardStep5Container').empty();
  showStep(1);
}

function ensureBookUploadDraftSessionId() {
  if (!bookUploadState.sessionId) {
    bookUploadState.sessionId = 'draft-' + new Date().getTime() + '-' + Math.random().toString(36).substr(2, 9);
  }
}

function scheduleBookUploadDraftSave() {
  if (bookUploadResumingDraft) {
    return;
  }
  if (!bookUploadState.courseCode && !bookUploadState.courseName) {
    return;
  }
  clearTimeout(bookUploadDraftSaveTimer);
  bookUploadDraftSaveTimer = setTimeout(function() {
    saveBookUploadDraft(false);
  }, 1500);
}

function saveBookUploadDraft(showToast) {
  if (bookUploadDraftSaving || bookUploadResumingDraft) {
    return;
  }
  if (!bookUploadState.courseCode || !bookUploadState.courseName) {
    return;
  }
  ensureBookUploadDraftSessionId();
  if ($('#lessonsTableBody').length) {
    collectAndSync();
  }

  bookUploadDraftSaving = true;
  $.ajax({
    url: getBookUploadApiUrl('save-draft'),
    type: 'POST',
    contentType: APPLICATION_JSON_VALUE,
    data: JSON.stringify({
      sessionId: bookUploadState.sessionId,
      courseCode: bookUploadState.courseCode,
      courseName: bookUploadState.courseName,
      domainId: bookUploadState.domainId,
      currentStep: bookUploadState.currentStep,
      totalPages: bookUploadState.totalPages,
      pdfUploaded: bookUploadState.pdfUploaded,
      lessonsSaved: bookUploadState.lessonsSaved,
      lessons: bookUploadState.lessons
    }),
    success: function(data) {
      bookUploadDraftSaving = false;
      if ((data.status === 'Success' || data.status === 'SUCCESS') && showToast) {
        showMessage(false, 'Draft saved');
      }
      if (data.deleted) {
        showMessage(true, data.message);
      }
      loadBookUploadDraftsList();
    },
    error: function() {
      bookUploadDraftSaving = false;
    }
  });
}

function loadBookUploadDraftsList() {
  var container = $('#bookUploadDraftsList');
  if (!container.length) {
    return;
  }

  $.ajax({
    url: getBookUploadApiUrl('drafts'),
    type: 'GET',
    success: function(data) {
      if (data.status !== 'Success' && data.status !== 'SUCCESS') {
        container.html('<div class="text-muted" style="font-size:13px;">Could not load drafts.</div>');
        return;
      }
      renderBookUploadDraftsList(data.drafts || []);
    },
    error: function() {
      container.html('<div class="text-muted" style="font-size:13px;">Could not load drafts.</div>');
    }
  });
}

function renderBookUploadDraftsList(drafts) {
  var container = $('#bookUploadDraftsList');
  bookUploadDrafts = drafts;
  if (!drafts.length) {
    container.html(
      '<div class="text-muted p-2" style="font-size:13px;background:#f8f9fa;border-radius:5px;">'
        + '<i class="fa fa-info-circle"></i> No saved drafts. Your progress is auto-saved as you work.'
      + '</div>'
    );
    return;
  }

  var html = '<div class="list-group">';
  for (var i = 0; i < drafts.length; i++) {
    var d = drafts[i];
    var step = d.currentStep || 1;
    var stepLabel = BOOK_UPLOAD_STEP_LABELS[step] || ('Step ' + step);
    var updated = formatBookUploadDraftDate(d.updatedAt);
    var pagesInfo = d.pdfUploaded && d.totalPages ? (' &nbsp;|&nbsp; ' + d.totalPages + ' pages') : '';
    var lessonInfo = d.lessons && d.lessons.length ? (' &nbsp;|&nbsp; ' + d.lessons.length + ' lessons') : '';

    html += '<div class="list-group-item list-group-item-action d-flex justify-content-between align-items-center" style="font-size:13px;">'
      + '<div>'
        + '<b>' + escapeHtml(d.courseCode || '—') + '</b> — ' + escapeHtml(d.courseName || '')
        + '<div class="text-muted" style="font-size:12px;">'
          + stepLabel + pagesInfo + lessonInfo
          + (updated ? (' &nbsp;|&nbsp; Saved ' + updated) : '')
        + '</div>'
      + '</div>'
      + '<div class="btn-group btn-group-sm">'
        + '<button class="btn btn-primary" onclick="resumeBookUploadDraft(\'' + escapeHtml(d.sessionId) + '\');">'
          + '<i class="fa fa-play"></i> Resume</button>'
        + '<button class="btn btn-outline-danger" onclick="deleteBookUploadDraft(\'' + escapeHtml(d.sessionId) + '\', true);">'
          + '<i class="fa fa-trash"></i></button>'
      + '</div>'
    + '</div>';
  }
  html += '</div>';
  container.html(html);
  paginateBookUploadList(container);
}

/** Shows 5 rows at a time. The page is remembered, because auto-save redraws the drafts list. */
function paginateBookUploadList(container) {
  var pageSize = 5;
  var rows = container.find('.list-group-item');
  var pageCount = Math.ceil(rows.length / pageSize);
  if (pageCount < 2) {
    return;
  }
  var pager = $('<div class="d-flex justify-content-between align-items-center mt-2" style="font-size:13px;">'
    + '<span class="text-muted"></span>'
    + '<div><button type="button" class="btn btn-sm btn-outline-primary mr-1">Previous</button>'
    + '<button type="button" class="btn btn-sm btn-outline-primary">Next</button></div></div>');
  var buttons = pager.find('button');

  function show(page) {
    page = Math.max(0, Math.min(page, pageCount - 1));
    container.data('page', page);
    var start = page * pageSize;
    rows.each(function(i) {
      var visible = i >= start && i < start + pageSize;
      // d-flex is !important, so it has to come off for the row to hide
      $(this).toggleClass('d-flex', visible).toggle(visible);
    });
    pager.find('span').text((start + 1) + '-' + Math.min(start + pageSize, rows.length) + ' of ' + rows.length);
    buttons.eq(0).prop('disabled', page === 0);
    buttons.eq(1).prop('disabled', page === pageCount - 1);
  }

  buttons.eq(0).on('click', function() { show(container.data('page') - 1); });
  buttons.eq(1).on('click', function() { show(container.data('page') + 1); });
  container.append(pager);
  show(container.data('page') || 0);
}

function formatBookUploadDraftDate(isoStr) {
  if (!isoStr) return '';
  try {
    var d = new Date(isoStr);
    return d.toLocaleString();
  } catch (e) {
    return isoStr;
  }
}

function resumeBookUploadDraft(sessionId) {
  customLoader(true);
  $.ajax({
    url: getBookUploadApiUrl('load-draft'),
    type: 'POST',
    contentType: APPLICATION_JSON_VALUE,
    data: JSON.stringify({sessionId: sessionId}),
    success: function(data) {
      customLoader(false);
      if (data.status === 'Success' || data.status === 'SUCCESS') {
        applyBookUploadDraft(data.draft);
      } else {
        showMessage(true, data.message || 'Could not load draft');
        loadBookUploadDraftsList();
      }
    },
    error: function() {
      customLoader(false);
      showMessage(true, 'Error loading draft');
    }
  });
}

function applyBookUploadDraft(draft) {
  bookUploadResumingDraft = true;

  bookUploadState.sessionId = draft.sessionId || '';
  bookUploadState.courseCode = draft.courseCode || '';
  bookUploadState.courseName = draft.courseName || '';
  bookUploadState.domainId = draft.domainId || 1;
  bookUploadState.totalPages = draft.totalPages || 0;
  bookUploadState.currentStep = draft.currentStep || 1;
  bookUploadState.pdfUploaded = !!draft.pdfUploaded;
  bookUploadState.lessonsSaved = !!draft.lessonsSaved;
  bookUploadState.lessons = draft.lessons || [];

  buildStep1();
  buildStep2();

  if (bookUploadState.pdfUploaded) {
    restoreStep2FromDraft();
  }

  var step = bookUploadState.currentStep;
  if (step >= 3) {
    buildStep3();
  }
  if (step >= 4) {
    buildStep4();
    restoreVideosFromDraft(draft.lessonVideos || {});
  }
  if (step >= 5) {
    buildStep5();
  }

  showStep(step);
  bookUploadResumingDraft = false;
  scheduleBookUploadDraftSave();

  $('html, body').animate({
    scrollTop: $('#bookUploadWizardSection').offset() ? $('#bookUploadWizardSection').offset().top - 80 : 0
  }, 300);

  showMessage(false, 'Draft resumed at step ' + step + ': ' + (BOOK_UPLOAD_STEP_LABELS[step] || ''));
}

function restoreStep2FromDraft() {
  $('#pdfDropZone').hide();
  $('#pdfUploadProgress').hide();
  $('#step2NextBtn').prop('disabled', false);

  var resultHtml =
    '<div class="alert alert-success d-flex justify-content-between align-items-center">'
      + '<div>'
        + '<i class="fa fa-check-circle"></i> PDF restored from draft'
        + '<div class="mt-2">'
          + '<b>Total Pages:</b> ' + bookUploadState.totalPages
          + ' &nbsp; | &nbsp; <b>Course:</b> ' + escapeHtml(bookUploadState.courseCode + '@' + bookUploadState.courseName)
        + '</div>'
      + '</div>'
      + '<button class="btn btn-sm btn-outline-danger" onclick="reUploadPdf();"><i class="fa fa-refresh"></i> Re-upload PDF</button>'
    + '</div>'
    + '<div class="row mt-2">'
      + '<div class="col-md-3">'
        + thumbnailCardHtml('Book thumbnail')
      + '</div>'
      + '<div class="col-md-9">'
        + '<div class="card"><div class="card-body">'
          + '<h6>Page Preview</h6>'
          + '<div id="pagePreviewStrip" style="display:flex;overflow-x:auto;gap:5px;padding:5px;"></div>'
        + '</div></div>'
      + '</div>'
    + '</div>';
  $('#pdfUploadResult').html(resultHtml).show();
  renderPagePreviewStrip(bookUploadState.sessionId, bookUploadState.courseCode, Math.min(bookUploadState.totalPages, 10));
}

function restoreVideosFromDraft(lessonVideos) {
  for (var folder in lessonVideos) {
    if (!lessonVideos.hasOwnProperty(folder)) continue;
    var files = lessonVideos[folder];
    var lessonIndex = -1;
    for (var i = 0; i < bookUploadState.lessons.length; i++) {
      if (bookUploadState.lessons[i].folderName === folder) {
        lessonIndex = i;
        break;
      }
    }
    if (lessonIndex < 0) continue;

    var listEl = $('#videoList' + lessonIndex);
    for (var f = 0; f < files.length; f++) {
      var storedName = files[f];
      var itemId = 'video_restored_' + lessonIndex + '_' + f;
      listEl.append(
        '<div id="' + itemId + '" class="d-flex align-items-center mb-1 p-1" style="background:#f0f0f0;border-radius:3px;">'
          + '<i class="fa fa-video-camera mr-2 text-success"></i>'
          + '<span style="flex:1;font-size:13px;">' + escapeHtml(storedName) + '</span>'
          + '<span class="text-success"><i class="fa fa-check"></i> Saved in DB</span> '
          + '<button class="btn btn-sm btn-outline-danger ml-1" onclick="deleteVideo(' + lessonIndex
            + ',\'' + escapeHtml(storedName).replace(/'/g, "\\'") + '\',\'' + itemId + '\');">'
            + '<i class="fa fa-trash"></i></button>'
        + '</div>'
      );
    }
    updateVideoCount(lessonIndex);
    $('#videoCount' + lessonIndex).removeClass('badge-secondary').addClass('badge-success');
    $('#videoSection' + lessonIndex).show();
  }
}

function loadBookUploadResultsList() {
  $.ajax({
    url: getBookUploadApiUrl('upload-results'),
    type: 'GET',
    success: function(data) {
      if (data.status === 'Success' || data.status === 'SUCCESS') {
        renderBookUploadResultsList(data.results || []);
      } else {
        $('#bookUploadResultsList').html('<div class="text-muted" style="font-size:13px;">No upload history.</div>');
      }
    },
    error: function() {
      $('#bookUploadResultsList').html('<div class="text-danger" style="font-size:13px;">Failed to load upload history.</div>');
    }
  });
}

function renderBookUploadResultsList(results) {
  bookUploadResultsCache = results || [];
  if (!bookUploadResultsCache.length) {
    $('#bookUploadResultsList').html('<div class="text-muted" style="font-size:13px;">No completed uploads yet.</div>');
    return;
  }

  var html = '<div class="list-group">';
  for (var i = 0; i < bookUploadResultsCache.length; i++) {
    var r = bookUploadResultsCache[i];
    var status = r.uploadStatus || 'UNKNOWN';
    var badgeClass = 'badge-secondary';
    if (status === 'SUCCESS' || status === 'Success') {
      badgeClass = 'badge-success';
    } else if (status === 'PARTIAL_SUCCESS') {
      badgeClass = 'badge-warning';
    } else if (status === 'VALIDATION_FAILED' || status === 'FAILED') {
      badgeClass = 'badge-danger';
    }
    var updated = formatBookUploadDraftDate(r.updatedAt);
    var courseIds = [];
    if (r.sourceCourseId) courseIds.push('D1: ' + r.sourceCourseId);
    if (r.domain2CourseId) courseIds.push('D2: ' + r.domain2CourseId);
    if (r.domain5CourseId) courseIds.push('D5: ' + r.domain5CourseId);

    html += '<div class="list-group-item d-flex justify-content-between align-items-center py-2">'
      + '<div>'
        + '<b>' + escapeHtml(r.courseCode) + '</b> — ' + escapeHtml(r.courseName)
        + '<br/><small class="text-muted">' + (courseIds.length ? courseIds.join(' | ') + ' · ' : '') + updated + '</small>'
      + '</div>'
      + '<div class="text-right">'
        + '<span class="badge ' + badgeClass + ' mr-2">' + escapeHtml(status) + '</span>'
        + (status.toUpperCase() === 'SUCCESS'
          ? '<button type="button" class="btn btn-sm btn-outline-primary btn-change-uploaded-thumb mr-1" data-result-index="' + i + '">'
            + '<i class="fa fa-picture-o"></i> Change Thumbnail</button>'
          : '')
        + '<button type="button" class="btn btn-sm btn-outline-primary btn-view-upload-result" data-result-index="' + i + '">'
          + '<i class="fa fa-eye"></i> View</button>'
      + '</div>'
    + '</div>';
  }
  html += '</div>';
  $('#bookUploadResultsList').html(html);
  paginateBookUploadList($('#bookUploadResultsList'));
  $('#bookUploadResultsList').off('click', '.btn-view-upload-result').on('click', '.btn-view-upload-result', function() {
    var idx = parseInt($(this).attr('data-result-index'), 10);
    var item = bookUploadResultsCache[idx];
    if (item) {
      viewBookUploadResult(item.courseCode, item.courseName);
    }
  });
  $('#bookUploadResultsList').off('click', '.btn-change-uploaded-thumb').on('click', '.btn-change-uploaded-thumb', function() {
    var item = bookUploadResultsCache[parseInt($(this).attr('data-result-index'), 10)];
    if (item) {
      openChangeThumbnailModal(item);
    }
  });
}

function openChangeThumbnailModal(book) {
  var currentUrl = 'https://k8school.s3.amazonaws.com/books/' + encodeURIComponent(book.courseCode) + '-thumb.jpg?v=' + Date.now();
  var imgStyle = 'max-width:100%;max-height:240px;border:1px solid #ddd;border-radius:5px;';
  $('#changeThumbModal').remove();
  $('body').append(
    '<div class="modal fade" id="changeThumbModal" tabindex="-1">'
      + '<div class="modal-dialog"><div class="modal-content">'
        + '<div class="modal-header"><h5>Change Thumbnail: ' + escapeHtml(book.courseCode) + '</h5>'
          + '<button type="button" class="close" data-dismiss="modal">&times;</button></div>'
        + '<div class="modal-body">'
          + '<div class="row text-center">'
            + '<div class="col-6"><div class="mb-2"><b>Current</b></div><img alt="Current thumbnail" src="' + currentUrl + '" style="' + imgStyle + '"></div>'
            + '<div class="col-6"><div class="mb-2"><b>New</b></div>'
              + '<img id="changeThumbPreview" alt="New thumbnail" style="display:none;' + imgStyle + '">'
              + '<div id="changeThumbEmpty" class="text-muted">No picture chosen</div></div>'
          + '</div>'
          + '<input type="file" id="changeThumbInput" class="mt-3" accept="image/jpeg,image/png">'
          + '<div class="text-muted" style="font-size:11px;">JPG or PNG</div>'
          + '<div class="alert alert-warning mt-3 mb-0">This changes the picture on every site that uses this book, including live. The old picture is kept as a backup.</div>'
          + '<div id="changeThumbError" class="text-danger mt-2"></div>'
        + '</div>'
        + '<div class="modal-footer">'
          + '<button type="button" class="btn btn-secondary" data-dismiss="modal">Cancel</button>'
          + '<button type="button" class="btn btn-primary" id="changeThumbSave" disabled>Change Thumbnail</button>'
        + '</div>'
      + '</div></div>'
    + '</div>'
  );
  var file = null;
  $('#changeThumbInput').on('change', function() {
    file = this.files[0] || null;
    var error = file ? thumbnailFileError(file) : '';
    if (error) file = null;
    $('#changeThumbError').text(error);
    $('#changeThumbSave').prop('disabled', !file);
    $('#changeThumbEmpty').toggle(!file);
    $('#changeThumbPreview').toggle(!!file).attr('src', file ? URL.createObjectURL(file) : '');
  });
  $('#changeThumbSave').on('click', function() {
    var button = $(this).prop('disabled', true).text('Changing...');
    var failed = function(message) {
      $('#changeThumbError').text(message);
      button.prop('disabled', false).text('Change Thumbnail');
    };
    postThumbnail('replace-uploaded-thumbnail', file, {
      courseCode: book.courseCode,
      courseName: book.courseName
    }, function(data) {
      if (isBookFileSaved(data)) {
        $('#changeThumbModal').modal('hide');
        showMessage(false, 'Thumbnail changed for ' + book.courseCode);
      } else {
        failed(data.httpStatus === undefined && data.message || 'Could not change the thumbnail. Please try again.');
      }
    });
  });
  $('#changeThumbModal').modal('show');
}

function thumbnailFileError(file) {
  return file.type !== 'image/jpeg' && file.type !== 'image/png' ? 'Please choose a JPG or PNG image' : '';
}

function applyUploadResultToState(result) {
  if (!result) return;
  bookUploadState.sourceCourseId = result.sourceCourseId || null;
  bookUploadState.domain2CourseId = result.domain2CourseId || null;
  bookUploadState.domain5CourseId = result.domain5CourseId || null;
  if (result.sessionId) {
    bookUploadState.sessionId = result.sessionId;
  }
  if (result.domainId) {
    bookUploadState.domainId = result.domainId;
  }
}

function viewBookUploadResult(courseCode, courseName) {
  $.ajax({
    url: getBookUploadApiUrl('upload-result')
      + '?courseCode=' + encodeURIComponent(courseCode)
      + '&courseName=' + encodeURIComponent(courseName),
    type: 'GET',
    success: function(data) {
      if (data.status !== 'SUCCESS' && data.status !== 'Success') {
        showMessage(true, data.message || 'Upload result not found');
        return;
      }
      var result = data.uploadResult;
      bookUploadState.courseCode = result.courseCode;
      bookUploadState.courseName = result.courseName;
      applyUploadResultToState(result);
      buildStep5FromStoredResult(result);
      showStep(5);
      var wizardEl = document.getElementById('bookUploadWizardSection');
      if (wizardEl) {
        wizardEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    error: function() {
      showMessage(true, 'Failed to load upload result');
    }
  });
}

function buildStep5FromStoredResult(result) {
  var html =
    '<div class="p-3">'
      + '<h5 class="mb-3">Step 5: Upload Status <small class="text-muted">(saved in database)</small></h5>'
      + '<div id="previewContent"></div>'
      + '<div class="d-flex justify-content-between mt-3">'
        + '<button class="btn btn-secondary" onclick="showStep(1);"><i class="fa fa-arrow-left"></i> Back</button>'
        + '<button class="btn btn-outline-primary" onclick="startNewBookUpload();"><i class="fa fa-plus"></i> New Upload</button>'
      + '</div>'
    + '</div>';
  $('#wizardStep5Container').html(html);
  handleUploadResponse({
    status: result.uploadStatus,
    message: result.message,
    sourceCourseId: result.sourceCourseId,
    domain2CourseId: result.domain2CourseId,
    domain5CourseId: result.domain5CourseId,
    domainCopyProgress: result.domainCopyProgress
  });
}

function checkStoredUploadResultForCurrentCourse() {
  if (!bookUploadState.courseCode || !bookUploadState.courseName) {
    return;
  }
  $.ajax({
    url: getBookUploadApiUrl('upload-result')
      + '?courseCode=' + encodeURIComponent(bookUploadState.courseCode)
      + '&courseName=' + encodeURIComponent(bookUploadState.courseName),
    type: 'GET',
    success: function(data) {
      if (data.status !== 'SUCCESS' && data.status !== 'Success') {
        return;
      }
      var r = data.uploadResult;
      if (!r || !r.domainCopyProgress || !r.domainCopyProgress.length) {
        return;
      }
      var sameSession = r.sessionId && bookUploadState.sessionId && r.sessionId === bookUploadState.sessionId;
      var needsAction = r.uploadStatus === 'PARTIAL_SUCCESS' || r.uploadStatus === 'FAILED'
        || r.uploadStatus === 'VALIDATION_FAILED';
      if (!sameSession && !needsAction) {
        return;
      }
      applyUploadResultToState(r);
      handleUploadResponse({
        status: r.uploadStatus,
        message: r.message,
        sourceCourseId: r.sourceCourseId,
        domain2CourseId: r.domain2CourseId,
        domain5CourseId: r.domain5CourseId,
        domainCopyProgress: r.domainCopyProgress
      });
    }
  });
}

var bookUploadOnYes = null;

// The Yes/No popup of the dashboard. It always shows a bin, so other questions bring their own icon.
function askBookUpload(question, icon, onYes) {
  bookUploadOnYes = onYes;
  showWarningMessage(escapeHtml(question), 'runBookUploadOnYes()');
  $('#remarksresetDelete .delete-modal i').attr('class', 'fa ' + icon + ' fa-4x');
  $('#remarksresetDelete').off('hidden.bs.modal.bookUpload').one('hidden.bs.modal.bookUpload', function() {
    $(this).find('.delete-modal i').attr('class', 'fa fa-trash fa-4x');
  });
}

// Only once, also when Yes is clicked twice while the popup closes
function runBookUploadOnYes() {
  var onYes = bookUploadOnYes;
  bookUploadOnYes = null;
  if (onYes) onYes();
}

function deleteBookUploadDraft(sessionId, deleteTempFiles) {
  askBookUpload('Delete this draft' + (deleteTempFiles ? ' and all uploaded files' : '') + '?', 'fa-trash', function() {
    deleteBookUploadDraftFinal(sessionId, deleteTempFiles);
  });
}

function deleteBookUploadDraftFinal(sessionId, deleteTempFiles) {
  // Off the list at once; the server deletes the files in the background
  renderBookUploadDraftsList(bookUploadDrafts.filter(function(draft) { return draft.sessionId !== sessionId; }));
  $.ajax({
    url: getBookUploadApiUrl('delete-draft'),
    type: 'POST',
    contentType: APPLICATION_JSON_VALUE,
    data: JSON.stringify({sessionId: sessionId, deleteTempFiles: !!deleteTempFiles}),
    success: function(data) {
      if (data.status === 'Success' || data.status === 'SUCCESS') {
        if (bookUploadState.sessionId === sessionId) {
          startNewBookUpload();
        } else {
          loadBookUploadDraftsList();
        }
        showMessage(false, 'Draft deleted');
      } else {
        showMessage(true, data.message || 'Could not delete draft');
        loadBookUploadDraftsList();
      }
    },
    error: function() {
      loadBookUploadDraftsList();
      showMessage(true, 'Error deleting draft');
    }
  });
}

// ===================== STEP 1: COURSE INFO =====================

function buildStep1() {
  var html =
    '<div class="p-3">'
      + '<h5 class="mb-3">Step 1: Course Information</h5>'
      + '<div class="row">'
        + '<div class="col-md-4 mb-3">'
          + '<label><b>Domain ID</b></label>'
          + '<input type="number" id="bookDomainId" class="form-control" placeholder="e.g. 1" value="' + (bookUploadState.domainId || 1) + '">'
        + '</div>'
        + '<div class="col-md-4 mb-3">'
          + '<label><b>Course Code</b></label>'
          + '<input type="text" id="bookCourseCode" class="form-control" placeholder="e.g. MSSS-07-V3" value="' + escapeHtml(bookUploadState.courseCode) + '">'
        + '</div>'
        + '<div class="col-md-4 mb-3">'
          + '<label><b>Course Name</b></label>'
          + '<input type="text" id="bookCourseName" class="form-control" placeholder="e.g. Social Science Success" value="' + escapeHtml(bookUploadState.courseName) + '">'
        + '</div>'
      + '</div>'
      + '<div id="courseNomenclaturePreview" class="mb-3 p-3" style="background:#f8f9fa;border-radius:5px;display:none;"></div>'
      + '<div class="text-right">'
        + '<button class="btn btn-primary" onclick="step1Next();">Next <i class="fa fa-arrow-right"></i></button>'
      + '</div>'
    + '</div>';
  $('#wizardStep1Container').html(html);

  $('#bookCourseCode, #bookCourseName').on('input', updateNomenclaturePreview);
  updateNomenclaturePreview();
}

function updateNomenclaturePreview() {
  var code = $('#bookCourseCode').val().trim();
  var name = $('#bookCourseName').val().trim();
  if (code && name) {
    var preview =
      '<b>Generated Nomenclature:</b><br/>'
      + '<table class="table table-sm table-bordered mt-2" style="font-size:13px;">'
        + '<tr><td style="width:180px;">Course Folder</td><td><code>' + code + '@' + name + '</code></td></tr>'
        + '<tr><td>Book PDF</td><td><code>' + code + '-book.pdf</code></td></tr>'
        + '<tr><td>Thumbnail</td><td><code>' + code + '-thumb.jpg</code></td></tr>'
        + '<tr><td>Page Index</td><td><code>' + code + '-page.txt</code></td></tr>'
        + '<tr><td>Book Pages Folder</td><td><code>' + code + '-book/</code></td></tr>'
      + '</table>';
    $('#courseNomenclaturePreview').html(preview).show();
  } else {
    $('#courseNomenclaturePreview').hide();
  }
}

function step1Next() {
  var code = $('#bookCourseCode').val().trim();
  var name = $('#bookCourseName').val().trim();
  var domainId = $('#bookDomainId').val().trim();
  if (!code || !name || !domainId) {
    showMessage(true, 'Please fill all fields');
    return;
  }
  var codeChanged = bookUploadState.courseCode !== code;
  var nameChanged = bookUploadState.courseName !== name;
  bookUploadState.courseCode = code;
  bookUploadState.courseName = name;
  bookUploadState.domainId = parseInt(domainId);

  if ((codeChanged || nameChanged) && bookUploadState.pdfUploaded) {
    bookUploadState.pdfUploaded = false;
    bookUploadState.sessionId = '';
    bookUploadState.totalPages = 0;
    bookUploadState.lessons = [];
    bookUploadState.lessonsSaved = false;
    // Its table would bring the lessons of the other book back
    $('#wizardStep3Container, #wizardStep4Container, #wizardStep5Container').empty();
    buildStep2();
  }
  ensureBookUploadDraftSessionId();
  saveBookUploadDraft(false);
  showStep(2);
}

// ===================== STEP 2: UPLOAD PDF =====================

function buildStep2() {
  var html =
    '<div class="p-3">'
      + '<h5 class="mb-3">Step 2: Upload Book Folder or PDF</h5>'
      + '<div class="text-center p-4 mb-3" style="border:2px dashed #007bff;border-radius:10px;background:#f8f9fa;" id="pdfDropZone">'
        + '<i class="fa fa-file-pdf-o" style="font-size:48px;color:#dc3545;"></i>'
        + '<h5 class="mt-2">Drag the book folder here, or choose it</h5>'
        + '<p class="text-muted">From the folder, the PDF, the lessons (page.txt), the thumbnail and the videos are all taken automatically.'
          + '<br>For a book in two parts, drag both folders here together, or choose one part after the other.</p>'
        + '<div id="bookPartStatus" class="alert alert-info" style="display:none;"></div>'
        // For a folder the browser asks "Upload 220 files to this site?" in a box of its own, which a page cannot change.
        // It does not ask for dragged folders or for single files.
        + '<input type="file" id="bookFolderInput" webkitdirectory multiple style="display:none;" onchange="handleBookFiles(this);">'
        + '<button type="button" class="btn btn-primary mr-2" onclick="$(\'#bookFolderInput\').click();">'
          + '<i class="fa fa-folder-open"></i> Choose Book Folder</button>'
        + '<input type="file" id="bookPdfFileInput" accept=".pdf,.txt,.jpg,.jpeg,.png" multiple style="display:none;" onchange="handleBookFiles(this);">'
        + '<button type="button" class="btn btn-outline-primary" title="Select the PDF, page.txt and thumbnail together" '
          + 'onclick="$(\'#bookPdfFileInput\').click();"><i class="fa fa-file"></i> Choose Files</button>'
      + '</div>'
      + '<div id="pdfUploadProgress" style="display:none;">'
        + '<div class="progress mb-2"><div class="progress-bar progress-bar-striped progress-bar-animated" id="pdfProgressBar" style="width:0%"></div></div>'
        + '<p id="pdfUploadStatus" class="text-center text-muted">Processing PDF...</p>'
      + '</div>'
      + '<div id="pdfUploadResult" style="display:none;"></div>'
      + '<div class="d-flex justify-content-between mt-3">'
        + '<button class="btn btn-secondary" onclick="showStep(1);"><i class="fa fa-arrow-left"></i> Back</button>'
        + '<button class="btn btn-primary" id="step2NextBtn" onclick="goToStep3();" disabled>Next <i class="fa fa-arrow-right"></i></button>'
      + '</div>'
    + '</div>';
  $('#wizardStep2Container').html(html);
  bookPartsChosen = [];

  acceptDroppedFolders(document.getElementById('pdfDropZone'), useBookFolder, useBookFiles);
}

function acceptDroppedFolders(dropZone, onFolders, onFiles) {
  function showDragging(dragging) {
    $(dropZone).css({borderColor: dragging ? '#28a745' : '#007bff', background: dragging ? '#e8f5e9' : '#f8f9fa'});
  }
  dropZone.addEventListener('dragover', function(e) {
    e.preventDefault();
    showDragging(true);
  });
  dropZone.addEventListener('dragleave', function(e) {
    e.preventDefault();
    showDragging(false);
  });
  dropZone.addEventListener('drop', function(e) {
    e.preventDefault();
    showDragging(false);
    var entries = Array.prototype.map.call(e.dataTransfer.items || [], function(item) {
      return item.webkitGetAsEntry && item.webkitGetAsEntry();
    }).filter(Boolean);
    var folders = entries.filter(function(entry) { return entry.isDirectory; });
    if (folders.length && folders.length < entries.length) {
      showMessage(true, 'Please drag only folders, or only files.');
    } else if (folders.length) {
      readDroppedFolders(folders, onFolders, function() {
        showMessage(true, 'The folder could not be read. Please choose it with the button.');
      });
    } else if (e.dataTransfer.files.length) {
      onFiles(Array.prototype.slice.call(e.dataTransfer.files));
    }
  });
}

// The files of the chosen book folder, for the upload with this sessionId
var bookUploadFolder = null;

// A file directly in the book folder, not in one of its lesson folders
function findInBookFolder(files, namePattern) {
  return files.filter(function(file) {
    return file.webkitRelativePath.split('/').length === 2 && file.name.charAt(0) !== '.' && namePattern.test(file.name);
  })[0];
}

var BOOK_THUMBNAIL = /-thumb\.(jpe?g|png)$/i;
var BOOK_PART_NAME = /-(I{1,3}|IV)(?=-|$)/i;

// 2 for "MSMA-II-08@Mathematics Success", and 0 for a book that is not in parts
function bookPartNumber(folder) {
  var part = BOOK_PART_NAME.exec(folder.split('@')[0]);
  return part ? ['I', 'II', 'III', 'IV'].indexOf(part[1].toUpperCase()) + 1 : 0;
}

function bookFolderCode(folder) {
  return folder.indexOf('@') > 0 ? folder.split('@')[0] : '';
}

// The parts "MSMA-I-08" and "MSMA-II-08" are the book "R-MSMA-08-V2" here
function isPartOfThisBook(folder) {
  var code = bookFolderCode(folder).replace(BOOK_PART_NAME, '').replace(/^R-/i, '').toLowerCase();
  return !code || (bookUploadState.courseCode.replace(/^R-/i, '').toLowerCase() + '-').indexOf(code + '-') === 0;
}

// Empty when the files are of the book that is being uploaded
function otherBookWarning(files) {
  var folder = (files[0].webkitRelativePath || '').split('/')[0];
  var folderCode = bookFolderCode(folder);
  // The same book is "ESCS-03-V2" on disk and "R-ESCS-03-V2" here
  if (!folderCode || folderCode.replace(/^R-/i, '').toLowerCase()
      === bookUploadState.courseCode.replace(/^R-/i, '').toLowerCase()
      || lessonIndexesOfPart(bookPartNumber(folder)).length && isPartOfThisBook(folder)) {
    return '';
  }
  return 'These files are of ' + folderCode + ', but you are uploading ' + bookUploadState.courseCode + '. ';
}

function findVideosInFolder(files) {
  return sortVideosByName(files.filter(function(file) {
    return /\.(mp4|webm|mov)$/i.test(file.name) && file.name.charAt(0) !== '.';
  }));
}

function readDroppedFolders(folders, onDone, onError) {
  var files = [];
  var waiting = 0;
  var failed = false;

  function fail() {
    if (!failed) onError();
    failed = true;
  }

  function finished() {
    if (--waiting === 0 && !failed) onDone(files);
  }

  function read(entry) {
    waiting++;
    if (entry.isFile) {
      entry.file(function(file) {
        // The browser gives no path for a dropped file
        Object.defineProperty(file, 'webkitRelativePath', {value: entry.fullPath.replace(/^\//, ''), configurable: true});
        files.push(file);
        finished();
      }, fail);
      return;
    }
    var reader = entry.createReader();
    // Gives at most 100 entries at a time
    (function readMore() {
      reader.readEntries(function(entries) {
        if (!entries.length) {
          finished();
          return;
        }
        entries.forEach(read);
        readMore();
      }, fail);
    })();
  }

  // Counted first, so it is not finished before the last folder has started
  waiting++;
  folders.forEach(read);
  finished();
}

function handleBookFiles(input) {
  var files = Array.prototype.slice.call(input.files);
  input.value = '';
  bookPartInput = input.id;
  if (input.webkitdirectory) {
    useBookFolder(files);
  } else {
    useBookFiles(files);
  }
}

// Single files get the path they have in their book folder: "MSMA-I-08-page.txt" is of "MSMA-I-08"
function useBookFiles(files) {
  if (!files.length) return;
  function folderOf(file) {
    var code = /^(.+)-(?:book|page|thumb)\.\w+$/i.exec(file.name);
    return code ? code[1] + '@' : 'book';
  }
  var pdfs = files.filter(function(file) { return /\.pdf$/i.test(file.name); });
  if (!pdfs.length) {
    showMessage(true, 'Please select the PDF of the book too.');
    return;
  }
  files.forEach(function(file) {
    Object.defineProperty(file, 'webkitRelativePath', {
      value: folderOf(pdfs.length === 1 ? pdfs[0] : file) + '/' + file.name, configurable: true
    });
  });
  useBookFolder(files);
}

// The files of each book folder. The chosen folder can also be one that has the book folders in it.
function splitBookFolders(files) {
  var depth = findInBookFolder(files, /\.pdf$/i) ? 0 : 1;
  var byFolder = {};
  files.forEach(function(file) {
    var path = file.webkitRelativePath.split('/').slice(depth);
    if (path.length < 2) return;
    if (depth) Object.defineProperty(file, 'webkitRelativePath', {value: path.join('/'), configurable: true});
    (byFolder[path[0]] = byFolder[path[0]] || []).push(file);
  });
  var folders = Object.keys(byFolder).map(function(name) {
    return {name: name, part: bookPartNumber(name), files: byFolder[name]};
  });
  // Without a book folder in it, it is a book folder whose PDF is missing
  return depth && !folders.some(function(folder) { return findInBookFolder(folder.files, /-book\.pdf$/i); })
    ? null : folders;
}

// A part waits here for the other one
var bookPartsChosen = [];
// The other part is chosen in the same way: as a folder or as files
var bookPartInput = 'bookFolderInput';

function useBookFolder(files) {
  if (!files.length) return;
  var folders = splitBookFolders(files);
  if (folders && folders.length === 1 && folders[0].part) {
    folders = bookPartsChosen.filter(function(folder) { return folder.part !== folders[0].part; }).concat(folders);
    if (folders.length === 1) {
      bookPartsChosen = folders;
      showWaitingBookPart(folders[0]);
      return;
    }
  }
  bookPartsChosen = [];
  $('#bookPartStatus').hide();
  if (folders && folders.length > 1) {
    useBookParts(folders);
    return;
  }
  useWholeBookFolder(folders ? folders[0].files : files);
}

function bookFolderTitle(folder) {
  return folder.name.replace(/@$/, '');
}

function showWaitingBookPart(folder) {
  var other = folder.part === 1 ? 2 : 1;
  $('#bookPartStatus').html('<div class="mb-2"><i class="fa fa-check-circle"></i> <b>Part ' + folder.part + ' added:</b> '
    + escapeHtml(bookFolderTitle(folder)) + '. Now add Part ' + other + '.'
    + (findInBookFolder(folder.files, /page\.txt$/i) ? '' : '<br><b>Its page.txt is missing.</b> To make one book of both parts, '
      + 'choose Part ' + folder.part + ' again with its page.txt.') + '</div>'
    + '<button type="button" class="btn btn-sm btn-primary mr-2" onclick="$(\'#' + bookPartInput + '\').click();">'
      + '<i class="fa fa-folder-open"></i> Choose Part ' + other + '</button>'
    + '<button type="button" class="btn btn-sm btn-outline-primary" onclick="useWholeBookFolder(bookPartsChosen[0].files, true);">'
      + 'Upload Only Part ' + folder.part + '</button>').show();
}

// Makes one book of the folders "MSMA-I-08@..." and "MSMA-II-08@..."
function useBookParts(folders) {
  folders.sort(function(a, b) { return a.part - b.part; });
  if (!folders.every(function(folder, i) { return folder.part === i + 1; })) {
    showMessage(true, 'These folders are not Part 1 and Part 2 of a book. Their names need I and II, such as MSMA-I-08 and MSMA-II-08.');
    return;
  }
  var missing = [];
  folders.forEach(function(folder) {
    folder.pdf = findInBookFolder(folder.files, /-book\.pdf$/i) || findInBookFolder(folder.files, /\.pdf$/i);
    folder.pageTxt = findInBookFolder(folder.files, /page\.txt$/i);
    if (!folder.pdf) missing.push('the PDF of ' + bookFolderTitle(folder));
    if (!folder.pageTxt) missing.push('page.txt of ' + bookFolderTitle(folder));
  });
  if (missing.length) {
    showMessage(true, 'Missing: ' + missing.join(', ') + '. Every part needs its PDF and its page.txt.');
    return;
  }
  var others = folders.filter(function(folder) { return !isPartOfThisBook(folder.name); });
  askBookUpload((others.length ? 'You are uploading ' + bookUploadState.courseCode + ', but '
      + others.map(function(folder) { return bookFolderCode(folder.name); }).join(' and ') + ' looks like another book. ' : '')
    + 'Are you sure you want to make one book from ' + folders.map(function(folder) { return 'Part ' + folder.part + ': ' + bookFolderTitle(folder); }).join(', ')
    + '?', 'fa-book', function() {
    uploadPdfFile(folders[0].pdf, [].concat.apply([], folders.map(function(folder) { return folder.files; })), folders);
  });
}

function useWholeBookFolder(files, accepted) {
  var pdf = findInBookFolder(files, /-book\.pdf$/i) || findInBookFolder(files, /\.pdf$/i);
  if (!pdf) {
    showMessage(true, 'There is no PDF in this folder. Please use the folder that has the PDF and the L1, L2... folders in it.');
    return;
  }
  if (accepted) {
    uploadPdfFile(pdf, files);
    return;
  }
  var found = ['the PDF ' + pdf.name];
  var pageTxt = findInBookFolder(files, /page\.txt$/i);
  if (pageTxt) found.push('the lessons');
  if (findInBookFolder(files, BOOK_THUMBNAIL)) found.push('the thumbnail');
  var videos = findVideosInFolder(files).length;
  if (videos) found.push(videos + ' videos');
  askBookUpload(otherBookWarning(files) + 'Are you sure you want to upload ' + found.join(', ') + '?'
    + (pageTxt ? '' : ' There is no page.txt, so the lessons are read from the PDF.'), 'fa-book', function() {
    uploadPdfFile(pdf, files);
  });
}

// The same number as BookUploadDraftFileService.PIECE_SIZE
var BOOK_PIECE_SIZE = 28 * 1024 * 1024;
var BOOK_FILE_TRIES = 3;

function uploadPdfFile(file, folderFiles, parts) {
  if (!file.name.toLowerCase().endsWith('.pdf')) {
    showMessage(true, 'Please upload a PDF file.');
    return;
  }
  var pdfs = (parts || [{pdf: file}]).map(function(part) { return part.pdf; });
  var size = pdfs.reduce(function(sum, pdf) { return sum + pdf.size; }, 0);

  $('#pdfDropZone').hide();
  $('#pdfUploadProgress').show();
  $('#pdfProgressBar').css('width', '10%');

  var formData = new FormData();
  // The server names the pages as page.txt does, such as I-9 for page 9 of Part 1
  (parts || [{pageTxt: folderFiles && findInBookFolder(folderFiles, /page\.txt$/i)}]).forEach(function(part) {
    if (part.pageTxt) formData.append('pageTxt', part.pageTxt, part.pageTxt.name);
  });
  $('#pdfUploadStatus').text('Uploading PDF (' + (size / (1024 * 1024)).toFixed(1) + ' MB)...');
  formData.append('courseCode', bookUploadState.courseCode);
  formData.append('courseName', bookUploadState.courseName);

  if (size <= BOOK_PIECE_SIZE) {
    pdfs.forEach(function(pdf) { formData.append('file', pdf, pdf.name); });
    processPdf(formData, folderFiles);
    return;
  }
  // When Step 2 is built again, this upload is no longer followed
  var progressBox = $('#pdfUploadProgress')[0];
  var sentBefore = 0;
  function sendNextPdf(index) {
    if (index === pdfs.length) {
      processPdf(formData, folderFiles);
      return;
    }
    sendInPieces(pdfs[index], function(sent) {
      if (document.contains(progressBox)) showPdfSent(sentBefore + sent, size);
    }, function(data) {
      if (!document.contains(progressBox)) return;
      if (!isBookFileSaved(data)) {
        showPdfUploadError('Upload failed: ' + (data.message || 'Unknown error'));
        return;
      }
      formData.append('uploadId', data.uploadId);
      formData.append('size', pdfs[index].size);
      sentBefore += pdfs[index].size;
      sendNextPdf(index + 1);
    });
  }
  sendNextPdf(0);
}

function showPdfSent(sent, size) {
  var pct = Math.round((sent / size) * 50);
  $('#pdfProgressBar').css('width', pct + '%');
  if (pct >= 50) {
    $('#pdfUploadStatus').text('PDF sent. Starting to convert the pages...');
  }
}

function processPdf(formData, folderFiles) {
  var inPieces = formData.has('uploadId');
  $.ajax({
    url: getBookUploadApiUrl('process-pdf'),
    type: 'POST',
    data: formData,
    processData: false,
    contentType: false,
    timeout: 1800000,
    xhr: function() {
      var xhr = new window.XMLHttpRequest();
      xhr.upload.addEventListener('progress', function(e) {
        if (e.lengthComputable && !inPieces) showPdfSent(e.loaded, e.total);
      });
      return xhr;
    },
    success: function(data) {
      if (data.status !== 'PROCESSING') {
        showPdfUploadError('Failed: ' + (data.message || 'Unknown error'));
        return;
      }
      // Kept on the progress box: when Step 2 is built again, this upload is no longer followed
      $('#pdfUploadProgress').data('job', data.sessionId);
      waitForBookUploadJob({
        job: 'pdf',
        sessionId: data.sessionId,
        courseCode: bookUploadState.courseCode,
        isWanted: function() {
          return $('#pdfUploadProgress').data('job') === data.sessionId;
        },
        onProgress: function(progress) {
          // A PDF that was sent in pieces is still being read
          if (!data.totalPages && !progress.totalPages) return;
          data.totalPages = data.totalPages || progress.totalPages;
          var pagesDone = progress.pagesDone || 0;
          $('#pdfProgressBar').css('width', (50 + Math.round(pagesDone / data.totalPages * 50)) + '%');
          $('#pdfUploadStatus').text('Converting pages: ' + pagesDone + ' of ' + data.totalPages + ' done');
        },
        onSuccess: function(done) {
          showProcessedPdf($.extend({}, done, data), folderFiles);
        },
        onError: function(message) {
          showPdfUploadError('Failed: ' + message);
        }
      });
    },
    error: function() {
      showPdfUploadError('Upload failed. Please try again.');
    }
  });
}

// Asks the server every 2 seconds until the job is done. The server answers a long job at once and works
// in the background, because a request that takes about a minute is cut off on the live server.
function waitForBookUploadJob(options) {
  // Long enough to wait for another book, as the server converts one book at a time
  var STUCK_AFTER_MS = 10 * 60 * 1000;
  var failedCalls = 0;
  var lastSign = -1;
  var lastChange = Date.now();

  function ask() {
    if (!options.isWanted()) return;
    $.ajax({
      url: getBookUploadApiUrl('job-status'),
      type: 'GET',
      global: false,
      cache: false,
      timeout: 30000,
      data: {sessionId: options.sessionId, courseCode: options.courseCode, job: options.job},
      success: function(data) {
        if (!options.isWanted()) return;
        failedCalls = 0;
        if (data.status === 'Success' || data.status === 'SUCCESS') {
          options.onSuccess(data);
        } else if (data.status !== 'PROCESSING') {
          options.onError(data.message || 'Unknown error', data);
        } else {
          // The server says when it was stopped itself, so a big book may take as long as it needs
          var sign = data.seconds !== undefined ? data.seconds : data.pagesDone;
          if (sign !== undefined && sign !== lastSign) {
            lastSign = sign;
            lastChange = Date.now();
          }
          if (Date.now() - lastChange > STUCK_AFTER_MS) {
            options.onError('The server stopped working on this PDF. Please try again.', data);
            return;
          }
          if (options.onProgress) options.onProgress(data);
          setTimeout(ask, 2000);
        }
      },
      error: function() {
        if (!options.isWanted()) return;
        // A short network problem does not stop the work on the server
        if (++failedCalls >= 10) {
          options.onError('The server is not answering. Please try again.', {});
        } else {
          setTimeout(ask, 3000);
        }
      }
    });
  }
  ask();
}

function showPdfUploadError(message) {
  $('#pdfUploadProgress').hide();
  $('#pdfUploadResult').html(
    '<div class="alert alert-danger text-center">'
      + '<i class="fa fa-times-circle" style="font-size:36px;"></i>'
      + '<h5 class="mt-2">' + escapeHtml(message) + '</h5>'
      + '<button class="btn btn-primary mt-2" onclick="reUploadPdf();"><i class="fa fa-refresh"></i> Try Again</button>'
    + '</div>'
  ).show();
}

function showProcessedPdf(data, folderFiles) {
  bookUploadState.sessionId = data.sessionId;
  bookUploadState.totalPages = data.totalPages;
  bookUploadState.pdfUploaded = true;
  bookUploadFolder = folderFiles ? {sessionId: data.sessionId, files: folderFiles, parts: data.lessons && data} : null;

  var resultHtml =
    '<div class="alert alert-success d-flex justify-content-between align-items-center">'
      + '<div>'
        + '<i class="fa fa-check-circle"></i> PDF processed successfully!'
        + '<div class="mt-2">'
          + '<b>Total Pages:</b> ' + data.totalPages
          + ' &nbsp; | &nbsp; <b>Course:</b> ' + data.courseFolder
        + '</div>'
      + '</div>'
      + '<button class="btn btn-sm btn-outline-danger" onclick="reUploadPdf();"><i class="fa fa-refresh"></i> Re-upload PDF</button>'
    + '</div>'
    + '<div class="row mt-2">'
      + '<div class="col-md-3">'
        + thumbnailCardHtml('Auto-generated thumbnail')
      + '</div>'
      + '<div class="col-md-9">'
        + '<div class="card"><div class="card-body">'
          + '<h6>Page Preview</h6>'
          + '<div id="pagePreviewStrip" style="display:flex;overflow-x:auto;gap:5px;padding:5px;"></div>'
        + '</div></div>'
      + '</div>'
    + '</div>';
  $('#pdfUploadResult').html(resultHtml).show();
  $('#pdfUploadProgress').hide();
  $('#step2NextBtn').prop('disabled', false);

  renderPagePreviewStrip(data.sessionId, bookUploadState.courseCode, Math.min(data.totalPages, 10));
  saveBookUploadDraft(false);
  findLessons(folderFiles && function() {
    var videos = findVideosInFolder(folderFiles);
    if (videos.length) {
      $('#pdfUploadResult').append('<div class="alert alert-info mt-2"><i class="fa fa-video-camera"></i> <b>'
        + videos.length + ' videos found in the folder.</b> They are added to their lessons in Step 4.</div>');
    }
    var thumbnail = findInBookFolder(folderFiles, BOOK_THUMBNAIL);
    if (thumbnail) {
      uploadCustomThumbnail({files: [thumbnail]});
    }
  });
}

function getBookFolderFiles() {
  return bookUploadFolder && bookUploadFolder.sessionId === bookUploadState.sessionId ? bookUploadFolder.files : null;
}

// page.txt of the book folder has the exact lessons; without it they are read from the contents page of the PDF
function findLessons(onDone) {
  var files = getBookFolderFiles();
  if (files && bookUploadFolder.parts) {
    // The server has already put the page.txt of the parts together
    var lessons = bookUploadFolder.parts.lessons;
    bookUploadState.firstPageLabel = bookUploadFolder.parts.firstPageLabel;
    setFoundLessons(lessons, 'read from the page.txt of all parts');
    if (onDone) onDone(lessons.length + ' lessons read from the page.txt of all parts. Please review them.', true);
    return;
  }
  var pageTxt = files && findInBookFolder(files, /page\.txt$/i);
  if (!pageTxt) {
    extractTocFromPdf(onDone);
    return;
  }
  var sessionId = bookUploadState.sessionId;
  $('#step2NextBtn').prop('disabled', true);

  function usePdfInstead(reason) {
    $('#pdfUploadResult').append('<div class="alert alert-warning mt-2"><i class="fa fa-exclamation-triangle"></i> '
      + escapeHtml(reason) + '. Looking for the lessons in the PDF instead.</div>');
    extractTocFromPdf(onDone);
  }

  var reader = new FileReader();
  reader.onerror = function() { usePdfInstead(pageTxt.name + ' could not be opened'); };
  reader.onload = function() {
    $.ajax({
      url: getBookUploadApiUrl('read-page-txt'),
      type: 'POST',
      contentType: APPLICATION_JSON_VALUE,
      data: JSON.stringify({sessionId: sessionId, courseCode: bookUploadState.courseCode, pageTxt: reader.result}),
      success: function(data) {
        if (bookUploadState.sessionId !== sessionId) return;
        if (data.status !== 'Success' && data.status !== 'SUCCESS') {
          usePdfInstead(data.message || 'page.txt could not be read');
          return;
        }
        bookUploadState.firstPageLabel = data.firstPageLabel;
        setFoundLessons(data.lessons, 'read from ' + pageTxt.name);
        $('#step2NextBtn').prop('disabled', false);
        if (onDone) {
          onDone(data.lessons.length + ' lessons read from ' + pageTxt.name + '. Please review them.', true);
        }
      },
      error: function() { usePdfInstead('page.txt could not be read'); }
    });
  };
  reader.readAsText(pageTxt);
}

function setFoundLessons(lessons, source) {
  bookUploadState.lessons = lessons.map(function(l) {
    return {
      folderName: l.folderName || '',
      lessonName: l.lessonName || '',
      startPage: l.startPage || '',
      endPage: l.endPage || '',
      eligibleProgress: l.eligibleProgress || 'N',
      eligibleGrading: l.eligibleGrading || 'N',
      completionDays: '' + (l.completionDays || 0),
      lessonType: l.lessonType || 'L',
      serialNumber: '' + (l.serialNumber || 0)
    };
  });
  $('#pdfUploadResult').append(
    '<div class="alert alert-info mt-2">'
      + '<i class="fa fa-magic"></i> <b>' + lessons.length + ' lessons ' + escapeHtml(source) + '.</b> '
      + 'You can review and edit them in the next step.'
    + '</div>'
  );
  saveBookUploadDraft(false);
}

function getPageImageUrl(page) {
  return getBookUploadApiUrl('page-image') + '?sessionId=' + bookUploadState.sessionId
    + '&courseCode=' + bookUploadState.courseCode + '&page=' + page
    + '&totalPages=' + bookUploadState.totalPages;
}

function getThumbnailUrl() {
  // The time stops the browser from showing the old picture after a custom one is uploaded
  return getBookUploadApiUrl('thumbnail') + '?sessionId=' + bookUploadState.sessionId
    + '&courseCode=' + encodeURIComponent(bookUploadState.courseCode)
    + '&courseName=' + encodeURIComponent(bookUploadState.courseName)
    + '&v=' + Date.now();
}

function thumbnailCardHtml(caption) {
  return '<div class="card"><div class="card-body text-center">'
      + '<img id="bookThumbImg" src="' + getThumbnailUrl() + '" alt="Book thumbnail" style="max-width:100%;max-height:200px;border:1px solid #ddd;border-radius:5px;">'
      + '<p id="bookThumbCaption" class="mt-2 mb-2 text-muted" style="font-size:12px;">' + caption + '</p>'
      + '<input type="file" id="bookThumbInput" accept="image/jpeg,image/png" style="display:none;" onchange="uploadCustomThumbnail(this);">'
      + '<button type="button" id="bookThumbBtn" class="btn btn-sm btn-outline-primary" onclick="$(\'#bookThumbInput\').click();">'
        + '<i class="fa fa-upload"></i> Upload Custom Thumbnail</button>'
      + '<div class="text-muted mt-1" style="font-size:11px;">JPG or PNG</div>'
    + '</div></div>';
}

function uploadCustomThumbnail(input) {
  var file = input.files[0];
  input.value = '';
  if (!file) return;
  var fileError = thumbnailFileError(file);
  if (fileError) {
    showMessage(true, fileError);
    return;
  }

  // Next waits too, so the book cannot be uploaded with the old thumbnail
  var buttons = $('#bookThumbBtn, #step2NextBtn').prop('disabled', true);
  $('#bookThumbCaption').text('Uploading...');
  postThumbnail('upload-thumbnail', file, {
    sessionId: bookUploadState.sessionId,
    courseCode: bookUploadState.courseCode,
    courseName: bookUploadState.courseName
  }, function(data) {
    if (isBookFileSaved(data)) {
      $('#bookThumbImg').attr('src', getThumbnailUrl());
      $('#bookThumbCaption').text('Custom thumbnail');
      showMessage(false, 'Thumbnail updated');
    } else {
      $('#bookThumbCaption').text('Thumbnail not changed');
      showMessage(true, data.httpStatus === undefined && data.message || 'Could not upload the thumbnail. Please try again.');
    }
    buttons.prop('disabled', false);
  });
}

function postThumbnail(action, file, fields, onAnswer) {
  if (file.size <= BOOK_PIECE_SIZE) {
    postBookFile(action, $.extend({file: file}, fields), onAnswer);
    return;
  }
  sendInPieces(file, $.noop, function(data) {
    if (isBookFileSaved(data)) {
      postBookFile(action, $.extend({uploadId: data.uploadId, size: file.size}, fields), onAnswer);
    } else {
      onAnswer(data);
    }
  });
}

function reUploadPdf() {
  bookUploadState.pdfUploaded = false;
  bookUploadState.sessionId = '';
  bookUploadState.totalPages = 0;
  bookUploadState.lessons = [];
  bookUploadState.lessonsSaved = false;
  $('#wizardStep3Container').empty();
  $('#wizardStep4Container').empty();
  $('#wizardStep5Container').empty();
  buildStep2();
  showStep(2);
}

function renderPagePreviewStrip(sessionId, courseCode, count) {
  var container = $('#pagePreviewStrip');
  for (var i = 1; i <= count; i++) {
    var imgUrl = getPageImageUrl(i);
    container.append(
      '<div style="flex-shrink:0;text-align:center;">'
        + '<img src="' + imgUrl + '" style="height:120px;border:1px solid #ddd;border-radius:3px;cursor:pointer;" '
        + 'onclick="previewPageFullSize(' + i + ');" title="Page ' + i + '">'
        + '<div style="font-size:10px;color:#999;">Pg ' + i + '</div>'
      + '</div>'
    );
  }
  if (bookUploadState.totalPages > count) {
    container.append(
      '<div style="flex-shrink:0;display:flex;align-items:center;padding:0 15px;color:#007bff;cursor:pointer;" '
        + 'onclick="showAllPages();">+ ' + (bookUploadState.totalPages - count) + ' more</div>'
    );
  }
}

function previewPageFullSize(pageNum) {
  var imgUrl = getPageImageUrl(pageNum);
  var modal =
    '<div class="modal fade" id="pagePreviewModal" tabindex="-1">'
      + '<div class="modal-dialog modal-lg"><div class="modal-content">'
        + '<div class="modal-header"><h5>Page ' + pageNum + ' of ' + bookUploadState.totalPages + '</h5>'
          + '<button type="button" class="close" data-dismiss="modal">&times;</button></div>'
        + '<div class="modal-body text-center">'
          + '<img src="' + imgUrl + '" style="max-width:100%;">'
        + '</div>'
        + '<div class="modal-footer">'
          + (pageNum > 1 ? '<button class="btn btn-sm btn-secondary" onclick="$(\'#pagePreviewModal\').modal(\'hide\');previewPageFullSize(' + (pageNum - 1) + ');"><i class="fa fa-arrow-left"></i> Prev</button>' : '')
          + (pageNum < bookUploadState.totalPages ? '<button class="btn btn-sm btn-primary" onclick="$(\'#pagePreviewModal\').modal(\'hide\');previewPageFullSize(' + (pageNum + 1) + ');">Next <i class="fa fa-arrow-right"></i></button>' : '')
        + '</div>'
      + '</div></div>'
    + '</div>';
  $('#pagePreviewModal').remove();
  $('body').append(modal);
  $('#pagePreviewModal').modal('show');
}

function autoDetectLessons() {
  collectAndSync();
  if (bookUploadState.lessons.length > 1) {
    askBookUpload('Replace the lessons in this table with the detected ones?', 'fa-magic', autoDetectLessonsFinal);
  } else {
    autoDetectLessonsFinal();
  }
}

function autoDetectLessonsFinal() {
  customLoader(true);
  findLessons(function(message, found) {
    customLoader(false);
    if (found) {
      buildStep3();
    }
    showMessage(!found, message);
  });
}

function extractTocFromPdf(onDone) {
  var message = 'Could not read the lessons from the PDF';
  var found = false;
  // Wait for the result: moving on early would keep only the default Cover row
  $('#step2NextBtn').prop('disabled', true);
  $('#tocDetecting').remove();
  $('#pdfUploadResult').append(
    '<div class="alert alert-info mt-2" id="tocDetecting"><i class="fa fa-spinner fa-spin"></i> Finding lessons in the PDF...</div>'
  );
  var sessionId = bookUploadState.sessionId;

  function finish() {
    $('#tocDetecting').remove();
    $('#step2NextBtn').prop('disabled', false);
    if (onDone) {
      onDone(message, found);
    }
  }

  function showResult(data) {
    console.log('extract-toc response:', data);
    bookUploadState.firstPageLabel = data.firstPageLabel;
    message = data.message || message;
    if ((data.status === 'Success' || data.status === 'SUCCESS') && data.lessons && data.lessons.length > 0) {
      setFoundLessons(data.lessons, 'auto-detected from Table of Contents');
      found = true;
      message = data.lessons.length + ' lessons found in the PDF. Please review them.';
    } else if (data.status === 'Success' || data.status === 'SUCCESS') {
      var msg = '<div class="alert alert-warning mt-2">'
        + '<i class="fa fa-exclamation-triangle"></i> TOC found but no lessons could be parsed.';
      if (data.tocTextPreview) {
        msg += '<br/><details><summary>Show raw TOC text</summary><pre style="max-height:300px;overflow:auto;font-size:11px;">'
          + escapeHtml(data.tocTextPreview) + '</pre></details>';
      }
      msg += '</div>';
      $('#pdfUploadResult').append(msg);
    } else {
      $('#pdfUploadResult').append(
        '<div class="alert alert-warning mt-2"><i class="fa fa-exclamation-triangle"></i> ' + (data.message || 'Could not extract TOC') + '</div>'
      );
    }
  }

  $.ajax({
    url: getBookUploadApiUrl('extract-toc'),
    type: 'POST',
    // The page's own loader would close as soon as the job has started
    global: false,
    contentType: APPLICATION_JSON_VALUE,
    data: JSON.stringify({
      sessionId: sessionId,
      courseCode: bookUploadState.courseCode,
      courseName: bookUploadState.courseName
    }),
    success: function(data) {
      if (data.status !== 'PROCESSING') {
        showResult(data);
        finish();
        return;
      }
      waitForBookUploadJob({
        job: 'toc',
        sessionId: sessionId,
        courseCode: bookUploadState.courseCode,
        isWanted: function() {
          return bookUploadState.sessionId === sessionId;
        },
        onSuccess: function(result) {
          showResult(result);
          finish();
        },
        onError: function(errorMessage, result) {
          showResult($.extend({}, result, {status: 'FAILED', message: errorMessage}));
          finish();
        }
      });
    },
    error: function(xhr) {
      console.log('extract-toc error:', xhr);
      finish();
    }
  });
}

// ===================== STEP 3: DEFINE LESSONS =====================

function goToStep3() {
  buildStep3();
  showStep(3);
}

function buildStep3() {
  if (bookUploadState.lessons.length === 0) {
    var firstPage = bookUploadState.firstPageLabel || '1';
    bookUploadState.lessons = [
      {folderName: 'Cover', lessonName: 'Cover', startPage: firstPage, endPage: firstPage, eligibleProgress: 'N', eligibleGrading: 'N', completionDays: '0', lessonType: 'C', serialNumber: '0'}
    ];
  }

  var html =
    '<div class="p-3">'
      + '<h5 class="mb-3">Step 3: Define Lessons <span class="text-muted" style="font-size:13px;">(Total pages: ' + bookUploadState.totalPages + ')</span></h5>'
      + '<div class="mb-2">'
        + '<button class="btn btn-sm btn-success mr-2" onclick="addLessonRow();"><i class="fa fa-plus"></i> Add Lesson</button>'
        + '<button class="btn btn-sm btn-info mr-2" onclick="addHeaderRow();"><i class="fa fa-bookmark"></i> Add Header/Part</button>'
        + '<button class="btn btn-sm btn-warning" onclick="addTestRow();"><i class="fa fa-pencil-square"></i> Add Test Paper</button>'
        + '<button class="btn btn-sm btn-primary ml-2" onclick="autoDetectLessons();"><i class="fa fa-magic"></i> Auto-detect Lessons</button>'
      + '</div>'
      + '<div style="overflow-x:auto;">'
        + '<table class="table table-bordered table-sm" id="lessonsTable" style="font-size:13px;">'
          + '<thead class="thead-light">'
            + '<tr>'
              + '<th style="width:30px;">#</th>'
              + '<th style="width:120px;">Folder Name</th>'
              + '<th style="min-width:200px;">Lesson Name</th>'
              + '<th style="width:90px;">Start Page</th>'
              + '<th style="width:90px;">End Page</th>'
              + '<th style="width:60px;">Progress</th>'
              + '<th style="width:60px;">Grading</th>'
              + '<th style="width:60px;">Days</th>'
              + '<th style="width:130px;">Type</th>'
              + '<th style="width:60px;">Serial</th>'
              + '<th style="width:80px;">Actions</th>'
            + '</tr>'
          + '</thead>'
          + '<tbody id="lessonsTableBody"></tbody>'
        + '</table>'
      + '</div>'
      + '<div id="lessonPagePreview" class="mt-3" style="display:none;"></div>'
      + '<div class="d-flex justify-content-between mt-3">'
        + '<button class="btn btn-secondary" onclick="showStep(2);"><i class="fa fa-arrow-left"></i> Back</button>'
        + '<button class="btn btn-primary" onclick="step3Next();">Next <i class="fa fa-arrow-right"></i></button>'
      + '</div>'
    + '</div>';
  $('#wizardStep3Container').html(html);
  renderLessonRows();

  $('#lessonsTableBody').on('change input', '.lesson-field, .lesson-check', function() {
    scheduleBookUploadDraftSave();
  });
}

function renderLessonRows() {
  var tbody = $('#lessonsTableBody');
  tbody.empty();
  for (var i = 0; i < bookUploadState.lessons.length; i++) {
    tbody.append(buildLessonRow(i, bookUploadState.lessons[i]));
  }
}

function buildLessonRow(index, lesson) {
  var typeOptions = '';
  for (var t = 0; t < LESSON_TYPES.length; t++) {
    var sel = (LESSON_TYPES[t].code === lesson.lessonType) ? ' selected' : '';
    typeOptions += '<option value="' + LESSON_TYPES[t].code + '"' + sel + '>' + LESSON_TYPES[t].label + ' (' + LESSON_TYPES[t].code + ')</option>';
  }
  var progressChecked = lesson.eligibleProgress === 'Y' ? ' checked' : '';
  var gradingChecked = lesson.eligibleGrading === 'Y' ? ' checked' : '';

  return '<tr data-index="' + index + '">'
    + '<td class="text-center align-middle">' + (index + 1) + '</td>'
    + '<td><input type="text" class="form-control form-control-sm lesson-field" data-field="folderName" value="' + escapeHtml(lesson.folderName) + '"></td>'
    + '<td><input type="text" class="form-control form-control-sm lesson-field" data-field="lessonName" value="' + escapeHtml(lesson.lessonName) + '"></td>'
    + '<td><input type="text" class="form-control form-control-sm lesson-field" data-field="startPage" value="' + escapeHtml(lesson.startPage) + '" '
      + 'onfocus="showPagePreviewForLesson(' + index + ');" placeholder="I-1"></td>'
    + '<td><input type="text" class="form-control form-control-sm lesson-field" data-field="endPage" value="' + escapeHtml(lesson.endPage) + '" '
      + 'onfocus="showPagePreviewForLesson(' + index + ');" placeholder="I-10"></td>'
    + '<td class="text-center align-middle"><input type="checkbox" class="lesson-check" data-field="eligibleProgress"' + progressChecked + '></td>'
    + '<td class="text-center align-middle"><input type="checkbox" class="lesson-check" data-field="eligibleGrading"' + gradingChecked + '></td>'
    + '<td><input type="number" class="form-control form-control-sm lesson-field" data-field="completionDays" value="' + lesson.completionDays + '" min="0"></td>'
    + '<td><select class="form-control form-control-sm lesson-field" data-field="lessonType">' + typeOptions + '</select></td>'
    + '<td><input type="number" class="form-control form-control-sm lesson-field" data-field="serialNumber" value="' + lesson.serialNumber + '" min="0"></td>'
    + '<td class="text-center align-middle">'
      + '<button class="btn btn-sm btn-outline-danger" onclick="removeLessonRow(' + index + ');" title="Remove"><i class="fa fa-trash"></i></button> '
      + '<button class="btn btn-sm btn-outline-secondary" onclick="moveLessonRow(' + index + ',-1);" title="Move Up"><i class="fa fa-arrow-up"></i></button> '
      + '<button class="btn btn-sm btn-outline-secondary" onclick="moveLessonRow(' + index + ',1);" title="Move Down"><i class="fa fa-arrow-down"></i></button>'
    + '</td>'
  + '</tr>';
}

function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function collectLessonsFromTable() {
  var lessons = [];
  $('#lessonsTableBody tr').each(function() {
    var row = $(this);
    var lesson = {};
    row.find('.lesson-field').each(function() {
      lesson[$(this).data('field')] = $(this).val();
    });
    row.find('.lesson-check').each(function() {
      lesson[$(this).data('field')] = $(this).is(':checked') ? 'Y' : 'N';
    });
    lessons.push(lesson);
  });
  return lessons;
}

function addLessonRow() {
  collectAndSync();
  var nextSerial = bookUploadState.lessons.length;
  var nextLessonNum = bookUploadState.lessons.filter(function(l) { return l.lessonType === 'L'; }).length + 1;
  bookUploadState.lessons.push({
    folderName: 'L' + nextLessonNum,
    lessonName: '',
    startPage: '',
    endPage: '',
    eligibleProgress: 'Y',
    eligibleGrading: 'Y',
    completionDays: '10',
    lessonType: 'L',
    serialNumber: '' + nextSerial
  });
  renderLessonRows();
}

function addHeaderRow() {
  collectAndSync();
  bookUploadState.lessons.push({
    folderName: 'Part ' + (bookUploadState.lessons.filter(function(l) { return l.lessonType === 'H'; }).length + 1),
    lessonName: '',
    startPage: '',
    endPage: '',
    eligibleProgress: 'N',
    eligibleGrading: 'N',
    completionDays: '0',
    lessonType: 'H',
    serialNumber: '0'
  });
  renderLessonRows();
}

function addTestRow() {
  collectAndSync();
  var tpNum = bookUploadState.lessons.filter(function(l) { return l.lessonType === 'T'; }).length + 1;
  bookUploadState.lessons.push({
    folderName: 'TP' + tpNum,
    lessonName: 'MODEL TEST PAPER ' + tpNum,
    startPage: '',
    endPage: '',
    eligibleProgress: 'N',
    eligibleGrading: 'N',
    completionDays: '0',
    lessonType: 'T',
    serialNumber: '0'
  });
  renderLessonRows();
}

function removeLessonRow(index) {
  collectAndSync();
  bookUploadState.lessons.splice(index, 1);
  renderLessonRows();
}

function moveLessonRow(index, direction) {
  collectAndSync();
  var newIndex = index + direction;
  if (newIndex < 0 || newIndex >= bookUploadState.lessons.length) return;
  var temp = bookUploadState.lessons[index];
  bookUploadState.lessons[index] = bookUploadState.lessons[newIndex];
  bookUploadState.lessons[newIndex] = temp;
  renderLessonRows();
}

function collectAndSync() {
  var collected = collectLessonsFromTable();
  if (collected.length > 0) {
    bookUploadState.lessons = collected;
  }
}

function showPagePreviewForLesson(index) {
  collectAndSync();
  var lesson = bookUploadState.lessons[index];
  if (!lesson || !lesson.startPage || !lesson.endPage) return;

  var startNum = parsePageNumber(lesson.startPage);
  var endNum = parsePageNumber(lesson.endPage);
  if (startNum <= 0 || endNum <= 0) return;

  var html = '<div class="card"><div class="card-body">'
    + '<h6><i class="fa fa-eye"></i> Page Preview: ' + escapeHtml(lesson.lessonName || lesson.folderName) + ' (Pages ' + lesson.startPage + ' to ' + lesson.endPage + ')</h6>'
    + '<div style="display:flex;overflow-x:auto;gap:5px;padding:5px;">';

  var maxPreview = Math.min(endNum - startNum + 1, 8);
  for (var p = startNum; p < startNum + maxPreview; p++) {
    var imgUrl = getPageImageUrl(p);
    html += '<div style="flex-shrink:0;text-align:center;">'
      + '<img src="' + imgUrl + '" style="height:100px;border:1px solid #ddd;border-radius:3px;cursor:pointer;" onclick="previewPageFullSize(' + p + ');">'
      + '<div style="font-size:10px;color:#999;">Pg ' + p + '</div>'
    + '</div>';
  }
  if ((endNum - startNum + 1) > maxPreview) {
    html += '<div style="flex-shrink:0;display:flex;align-items:center;padding:0 10px;color:#007bff;">+ ' + ((endNum - startNum + 1) - maxPreview) + ' more</div>';
  }
  html += '</div></div></div>';
  $('#lessonPagePreview').html(html).show();
}

function parsePageNumber(pageStr) {
  if (!pageStr) return 0;
  var parts = pageStr.split('-');
  if (parts.length === 2) {
    return parseInt(parts[1], 10);
  }
  return parseInt(pageStr, 10) || 0;
}

function formatLessonPageLabel(pageNum, sampleLabel, totalPages) {
  if (sampleLabel && sampleLabel.indexOf('-') >= 0) {
    return sampleLabel.substring(0, sampleLabel.lastIndexOf('-') + 1) + pageNum;
  }
  if (totalPages >= 100) {
    return ('00' + pageNum).slice(-3);
  }
  return ('0' + pageNum).slice(-2);
}

function computeLessonEndPages() {
  var totalPages = bookUploadState.totalPages || 0;
  var lessons = bookUploadState.lessons;
  for (var i = 0; i < lessons.length; i++) {
    var lesson = lessons[i];
    if (lesson.endPage && lesson.endPage.trim()) {
      continue;
    }
    var startPage = (lesson.startPage || '').trim();
    if (!startPage) {
      continue;
    }
    if (i < lessons.length - 1) {
      var nextStart = (lessons[i + 1].startPage || '').trim();
      var nextNum = parsePageNumber(nextStart);
      if (nextNum > 1) {
        lesson.endPage = formatLessonPageLabel(nextNum - 1, startPage, totalPages);
      } else {
        lesson.endPage = startPage;
      }
    } else if (totalPages > 0) {
      lesson.endPage = formatLessonPageLabel(totalPages, startPage, totalPages);
    }
  }
}

function step3Next() {
  collectAndSync();
  computeLessonEndPages();
  if (bookUploadState.lessons.length === 0) {
    showMessage(true, 'Please add at least one lesson');
    return;
  }
  var valid = true;
  for (var i = 0; i < bookUploadState.lessons.length; i++) {
    var l = bookUploadState.lessons[i];
    if (!l.folderName || !l.lessonName) {
      showMessage(true, 'Row ' + (i + 1) + ': Folder name and lesson name are required');
      valid = false;
      break;
    }
  }
  if (!valid) return;

  customLoader(true);
  $.ajax({
    url: getBookUploadApiUrl('save-lessons'),
    type: 'POST',
    contentType: APPLICATION_JSON_VALUE,
    data: JSON.stringify({
      sessionId: bookUploadState.sessionId,
      courseCode: bookUploadState.courseCode,
      courseName: bookUploadState.courseName,
      lessons: bookUploadState.lessons
    }),
    success: function(data) {
      customLoader(false);
      if (data.status === 'Success' || data.status === 'SUCCESS') {
        if (data.lessons && data.lessons.length) {
          bookUploadState.lessons = data.lessons;
        }
        bookUploadState.lessonsSaved = true;
        saveBookUploadDraft(false);
        buildStep4();
        showStep(4);
        showSavedVideos(function() {
          if (getBookFolderFiles() && findVideosInFolder(getBookFolderFiles()).length) {
            addVideosFromFolder(getBookFolderFiles());
          }
        });
      } else {
        showMessage(true, data.message || 'Failed to save lessons');
      }
    },
    error: function() {
      customLoader(false);
      showMessage(true, 'Error saving lessons');
    }
  });
}

// ===================== STEP 4: LESSON VIDEOS =====================

function buildStep4() {
  var html =
    '<div class="p-3">'
      + '<h5 class="mb-3">Step 4: Upload Lesson Videos <span class="text-muted" style="font-size:13px;">(Optional)</span></h5>'
      + '<div class="text-center p-3 mb-3" style="border:2px dashed #007bff;border-radius:10px;background:#f8f9fa;" id="videoDropZone">'
        + '<p class="text-muted mb-2">Drag the book folder here, or choose it, and each video goes to its lesson by the folder name (L1, L5, TP1...). '
          + '<br>You can also select many videos at once, when their names start with the lesson, such as L5-ESCS-03-V2-1.mp4. '
          + '<br>You can also add videos to one lesson below, or skip this step.</p>'
        + '<input type="file" id="bookVideoFolderInput" webkitdirectory multiple style="display:none;" onchange="handleBookVideoFolder(this);">'
        + '<button type="button" class="btn btn-primary mr-2" onclick="$(\'#bookVideoFolderInput\').click();">'
          + '<i class="fa fa-folder-open"></i> Choose Book Folder</button>'
        + '<input type="file" id="bookVideosInput" accept="video/*" multiple style="display:none;" onchange="handleBookVideoFolder(this);">'
        + '<button type="button" class="btn btn-outline-primary" onclick="$(\'#bookVideosInput\').click();">'
          + '<i class="fa fa-video-camera"></i> Choose Videos</button>'
      + '</div>'
      + '<div id="bookVideoSummary" aria-live="polite"></div>'
      + '<div id="lessonVideoList"></div>'
      + '<div class="d-flex justify-content-between mt-3">'
        + '<button class="btn btn-secondary" onclick="leaveVideoStep(backToStep3);"><i class="fa fa-arrow-left"></i> Back</button>'
        + '<button class="btn btn-primary" onclick="leaveVideoStep(goToStep5);">Next <i class="fa fa-arrow-right"></i></button>'
      + '</div>'
    + '</div>';
  $('#wizardStep4Container').html(html);
  acceptDroppedFolders(document.getElementById('videoDropZone'), useBookVideos, useBookVideos);

  var videoListHtml = '';
  for (var i = 0; i < bookUploadState.lessons.length; i++) {
    var lesson = bookUploadState.lessons[i];
    if (lesson.lessonType === 'H') continue;

    var typeIcon = getLessonTypeIcon(lesson.lessonType);
    videoListHtml +=
      '<div class="card mb-2">'
        + '<div class="card-header p-2 d-flex justify-content-between align-items-center" style="cursor:pointer;background:#f8f9fa;" '
          + 'onclick="$(\'#videoSection' + i + '\').toggle();">'
          + '<span><i class="fa ' + typeIcon + '"></i> <b>' + escapeHtml(lesson.folderName) + '</b> - ' + escapeHtml(lesson.lessonName) + '</span>'
          + '<span class="badge badge-secondary" id="videoCount' + i + '">0 videos</span>'
        + '</div>'
        + '<div id="videoSection' + i + '" class="card-body p-2" style="display:none;">'
          + '<div id="videoList' + i + '" class="mb-2"></div>'
          + '<input type="file" id="videoInput' + i + '" accept="video/*" multiple style="display:none;" '
            + 'onchange="handleVideoUpload(' + i + ', this.files);">'
          + '<button class="btn btn-sm btn-outline-primary" onclick="$(\'#videoInput' + i + '\').click();">'
            + '<i class="fa fa-upload"></i> Upload Video</button>'
        + '</div>'
      + '</div>';
  }
  $('#lessonVideoList').html(videoListHtml);
}

// Step 4 is built again after every visit to Step 3, so the videos already sent have to be listed again
function showSavedVideos(onDone) {
  var sessionId = bookUploadState.sessionId;
  $.ajax({
    url: getBookUploadApiUrl('load-draft'),
    type: 'POST',
    contentType: APPLICATION_JSON_VALUE,
    data: JSON.stringify({sessionId: sessionId}),
    success: function(data) {
      if (data.draft && bookUploadState.sessionId === sessionId) {
        restoreVideosFromDraft(data.draft.lessonVideos || {});
      }
    },
    complete: function() {
      if (bookUploadState.sessionId === sessionId && bookUploadState.currentStep === 4) onDone();
    }
  });
}

function backToStep3() {
  buildStep3();
  showStep(3);
}

// Several videos are sent at once. Each has its number from the start, so it does not matter which one ends first.
var BOOK_VIDEOS_AT_ONCE = 4;
var bookVideoQueue = [];
var bookVideoSending = 0;
var bookVideoNumbers = {};
var bookVideoItemCount = 0;
var bookVideosDone = {};
var bookVideosSent = 0;

function leaveVideoStep(go) {
  if (bookVideoSending) {
    showMessage(true, 'Please wait, the videos are still uploading');
    return;
  }
  // The failed videos are only listed here, so on another step they would be forgotten
  var failed = $('#lessonVideoList .video-failed');
  if (failed.length) {
    showMessage(true, failed.length + (failed.length === 1 ? ' video has' : ' videos have')
      + ' failed. Please retry or remove ' + (failed.length === 1 ? 'it' : 'them') + ' before you go on.');
    failed.closest('.card-body').show();
    failed[0].scrollIntoView({behavior: 'smooth', block: 'center'});
    return;
  }
  go();
}

function sortVideosByName(files) {
  // "-2" comes before "-10"
  return files.sort(function(a, b) {
    return a.name.localeCompare(b.name, undefined, {numeric: true, sensitivity: 'base'});
  });
}

// The rows below the heading "Part 2", up to the next part
function lessonIndexesOfPart(part) {
  var indexes = [];
  var current = 0;
  bookUploadState.lessons.forEach(function(lesson, i) {
    var heading = lesson.lessonType === 'H' && /^Part (\d+)$/i.exec(lesson.folderName.trim());
    if (heading) {
      current = Number(heading[1]);
    } else if (part && current === part) {
      indexes.push(i);
    }
  });
  return indexes;
}

// L1 of the second part is LII-1 in the book, and its AK1 is the first AK below "Part 2"
function findLessonInPart(part, indexes, name) {
  var parsed = /^(.*?)(\d*)$/.exec(name.trim().toLowerCase());
  var lesson = parsed[1] === 'l' && 'l' + ['i', 'ii', 'iii', 'iv'][part - 1] + '-' + parsed[2];
  var found = indexes.filter(function(i) {
    var folder = bookUploadState.lessons[i].folderName.trim().toLowerCase();
    return lesson ? folder === lesson : folder.replace(/\d+$/, '') === parsed[1];
  })[lesson ? 0 : (Number(parsed[2]) || 1) - 1];
  return found === undefined ? -1 : found;
}

// "Book/L5/L5-ESCS-03-V2-1.mp4" belongs to the lesson with the folder name L5
function findLessonOfVideo(file) {
  var parts = (file.webkitRelativePath || file.name).split('/');
  var names = [parts.length > 1 ? parts[parts.length - 2] : '', file.name.split('-')[0]];
  var part = parts.map(bookPartNumber).filter(Boolean)[0];
  var inPart = lessonIndexesOfPart(part);
  if (inPart.length && !/^(cover|tableofcontent)$/i.test(names[0].trim())) {
    var found = names[0] ? findLessonInPart(part, inPart, names[0]) : -1;
    // Never the lesson with this name in another part
    return found >= 0 || !names[1] ? found : findLessonInPart(part, inPart, names[1]);
  }
  for (var n = 0; n < names.length; n++) {
    for (var i = 0; i < bookUploadState.lessons.length; i++) {
      var lesson = bookUploadState.lessons[i];
      if (lesson.lessonType !== 'H' && names[n]
          && lesson.folderName.trim().toLowerCase() === names[n].trim().toLowerCase()) {
        return i;
      }
    }
  }
  return -1;
}

function handleBookVideoFolder(input) {
  var files = Array.prototype.slice.call(input.files);
  input.value = '';
  useBookVideos(files);
}

function useBookVideos(files) {
  if (!files.length) return;
  if (bookVideoSending) {
    showMessage(true, 'Please wait, the videos are still uploading');
    return;
  }
  var warning = otherBookWarning(files);
  if (!warning) {
    addVideosFromFolder(files);
    return;
  }
  askBookUpload(warning + 'Are you sure you want to use them?', 'fa-video-camera', function() {
    addVideosFromFolder(files);
  });
}

function addVideosFromFolder(files) {
  var videos = findVideosInFolder(files);
  var byLesson = {};
  var notMatched = [];
  var alreadyDone = 0;
  videos.forEach(function(file) {
    var lessonIndex = findLessonOfVideo(file);
    if (lessonIndex < 0) {
      notMatched.push(file.webkitRelativePath || file.name);
    } else if (bookVideosDone[bookVideoKey(bookUploadState.lessons[lessonIndex], file)]) {
      alreadyDone++;
    } else {
      (byLesson[lessonIndex] = byLesson[lessonIndex] || []).push(file);
    }
  });

  var lessonIndexes = Object.keys(byLesson);
  var haveVideos = lessonIndexes.filter(function(i) { return $('#videoList' + i).children().not('.video-failed').length > 0; });
  if (haveVideos.length && !alreadyDone) {
    askBookUpload(haveVideos.map(function(i) { return bookUploadState.lessons[i].folderName; }).join(', ')
      + ' already have videos. Add the videos of this folder too?', 'fa-video-camera', function() {
      sendVideosOfFolder(videos, byLesson, notMatched, alreadyDone);
    });
  } else {
    sendVideosOfFolder(videos, byLesson, notMatched, alreadyDone);
  }
}

function sendVideosOfFolder(videos, byLesson, notMatched, alreadyDone) {
  var lessonIndexes = Object.keys(byLesson);
  var matched = videos.length - notMatched.length - alreadyDone;
  var html = '';
  if (!videos.length) {
    html = '<div class="alert alert-warning">There are no videos in this selection.</div>';
  } else {
    html = '<div class="alert alert-info"><i class="fa fa-magic"></i> <b>' + (matched || !alreadyDone
        ? matched + ' videos matched to ' + lessonIndexes.length + ' lessons.' : 'No new videos in this selection.') + '</b>'
      + (alreadyDone ? ' ' + alreadyDone + ' were already uploaded.' : '')
      + ' <span id="bookVideoProgress"></span></div>';
    if (notMatched.length) {
      html += '<div class="alert alert-warning">' + notMatched.length + ' videos have no lesson with their folder name, so they were left out: '
        + escapeHtml(notMatched.join(', ')) + '</div>';
    }
  }
  $('#bookVideoSummary').html(html);
  lessonIndexes.forEach(function(i) {
    $('#videoSection' + i).show();
    handleVideoUpload(Number(i), byLesson[i]);
  });
}

function bookVideoKey(lesson, file) {
  return [bookUploadState.sessionId, lesson.folderName, file.name, file.size].join('|');
}

// The highest number in the lesson: videos already saved ("L9-R-ESCS-03-V3-05.mp4") and those waiting
function highestVideoNumber(lessonIndex) {
  var highest = 0;
  $('#videoList' + lessonIndex).children().each(function() {
    var saved = /-(\d+)\.[^.\s]+(\s|$)/.exec($(this).find('span:first').text());
    highest = Math.max(highest, $(this).data('number') || (saved ? Number(saved[1]) : 0));
  });
  return highest;
}

function handleVideoUpload(lessonIndex, files) {
  if (!bookVideoSending) bookVideosSent = 0;
  var lesson = bookUploadState.lessons[lessonIndex];
  sortVideosByName(Array.prototype.slice.call(files)).forEach(function(file) {
    var key = bookVideoKey(lesson, file);
    var failedRow = $('#videoList' + lessonIndex).children('.video-failed').filter(function() {
      return $(this).data('item').key === key;
    }).first();
    if (failedRow.length) {
      failedRow.data('item').file = file;
      putVideoInQueueAgain(failedRow);
      return;
    }
    // A video that is sent again keeps its place
    var number = bookVideoNumbers[key] = bookVideoNumbers[key] || highestVideoNumber(lessonIndex) + 1;
    var itemId = 'video_' + lessonIndex + '_new_' + (++bookVideoItemCount);
    $('#videoList' + lessonIndex).append(
      '<div id="' + itemId + '" class="d-flex align-items-center mb-1 p-1" style="background:#f0f0f0;border-radius:3px;">'
        + '<i class="fa fa-video-camera mr-2 text-primary"></i>'
        + '<span style="flex:1;font-size:13px;">' + escapeHtml(file.name) + ' (' + (file.size / (1024 * 1024)).toFixed(1) + ' MB)</span>'
        + '<span class="text-muted" style="font-size:12px;">Waiting...</span>'
      + '</div>'
    );
    var item = {
      lessonIndex: lessonIndex,
      folderName: lesson.folderName,
      key: key,
      number: number,
      sessionId: bookUploadState.sessionId,
      courseCode: bookUploadState.courseCode,
      courseName: bookUploadState.courseName,
      file: file,
      itemId: itemId,
      // What the server already has, so that a retry goes on from there
      sentPieces: {}
    };
    $('#' + itemId).data({number: number, item: item});
    bookVideoQueue.push(item);
  });
  sendNextVideos();
}

function putVideoInQueueAgain(row) {
  row.removeClass('video-failed').children('span').last().text('Waiting...');
  bookVideoQueue.push(row.data('item'));
}

function retryVideo(itemId) {
  var row = $('#' + itemId);
  if (!row.hasClass('video-failed')) return;
  putVideoInQueueAgain(row);
  sendNextVideos();
}

// Nothing of it is in the book yet, so there is nothing to delete on the server
function removeFailedVideo(itemId) {
  var row = $('#' + itemId);
  if (!row.hasClass('video-failed')) return;
  row.remove();
  sendNextVideos();
}

function retryFailedVideos() {
  $('#lessonVideoList .video-failed').each(function() { putVideoInQueueAgain($(this)); });
  sendNextVideos();
}

function sendNextVideos() {
  // Another book was opened meanwhile
  bookVideoQueue = bookVideoQueue.filter(function(item) { return item.sessionId === bookUploadState.sessionId; });
  while (bookVideoSending < BOOK_VIDEOS_AT_ONCE && bookVideoQueue.length) {
    bookVideoSending++;
    sendVideo(bookVideoQueue.shift());
  }
  $('#videoDropZone button').prop('disabled', bookVideoSending > 0);
  if (!bookVideoSending) {
    var failed = $('#lessonVideoList .video-failed').length;
    $('#bookVideoProgress').html(bookVideosSent + ' uploaded'
      + (failed ? ', <b class="text-danger">' + failed + ' failed.</b> '
        + '<button type="button" class="btn btn-sm btn-primary ml-1" onclick="retryFailedVideos();">'
          + '<i class="fa fa-refresh"></i> Retry Failed Videos</button>' : '.'));
    saveBookUploadDraft(false);
    return;
  }
  $('#bookVideoProgress').text('Uploading, ' + (bookVideoQueue.length + bookVideoSending) + ' left...');
}

function sendVideo(item) {
  uploadSingleVideo(item, function(storedName) {
    bookVideoSending--;
    if (storedName) {
      bookVideosSent++;
      bookVideosDone[item.key] = item.folderName + '/' + storedName;
    }
    sendNextVideos();
  });
}

function uploadSingleVideo(item, onDone) {
  var file = item.file;
  var row = $('#' + item.itemId);
  var storedName = '';
  row.children('span').last().text('Uploading...');

  function showFailed(message) {
    row.addClass('video-failed').children('span').last().html(
      '<span class="text-danger"><i class="fa fa-times"></i> ' + escapeHtml(message) + '</span> '
      + '<button type="button" class="btn btn-sm btn-outline-primary ml-1" onclick="retryVideo(\'' + item.itemId + '\');">'
        + '<i class="fa fa-refresh"></i> Retry</button>'
      + '<button type="button" class="btn btn-sm btn-outline-danger ml-1" title="Remove" aria-label="Remove" onclick="removeFailedVideo(\'' + item.itemId + '\');">'
        + '<i class="fa fa-trash"></i></button>');
  }

  function finish(data) {
    if (isBookFileSaved(data)) {
      storedName = data.storedFileName || file.name;
      row.find('span:first').text(storedName + ' (' + (file.size / (1024 * 1024)).toFixed(1) + ' MB)');
      row.children('span').last().html(
        '<span class="text-success"><i class="fa fa-check"></i></span> '
        + '<button class="btn btn-sm btn-outline-danger ml-1" onclick="deleteVideo(' + item.lessonIndex + ',\'' + escapeHtml(storedName) + '\',\'' + item.itemId + '\');">'
          + '<i class="fa fa-trash"></i></button>'
      );
    } else {
      showFailed(data.message || 'Failed');
    }
    updateVideoCount(item.lessonIndex);
    onDone(storedName);
  }

  function sendBigVideo() {
    var isRetry = item.sentPieces.count > 0;
    sendInPieces(file, function(sent) {
      row.children('span').last().text('Uploading ' + Math.floor(sent * 100 / file.size) + '%');
    }, function(data) {
      if (!isBookFileSaved(data)) {
        finish(data);
        return;
      }
      row.children('span').last().text('Saving...');
      sendBookFile('finish-video', {
        sessionId: item.sessionId,
        courseCode: item.courseCode,
        courseName: item.courseName,
        lessonFolder: item.folderName,
        videoNumber: item.number,
        uploadId: data.uploadId,
        size: file.size,
        fileName: file.name
      }, function(answer) {
        if (answer.sendAgain) {
          // The server does not have the pieces any more
          item.sentPieces = {};
          if (isRetry) {
            sendBigVideo();
            return;
          }
        }
        finish(answer);
      });
    }, item.sentPieces);
  }

  if (file.size > BOOK_PIECE_SIZE) {
    sendBigVideo();
  } else {
    sendBookFile('upload-video', {
      file: file,
      sessionId: item.sessionId,
      courseCode: item.courseCode,
      courseName: item.courseName,
      lessonFolder: item.folderName,
      videoNumber: item.number
    }, finish);
  }
}

function isBookFileSaved(data) {
  return data.status === 'Success' || data.status === 'SUCCESS';
}

// onAnswer always gets an answer; httpStatus is only there when the request itself failed
function postBookFile(action, fields, onAnswer) {
  var formData = new FormData();
  Object.keys(fields).forEach(function(name) { formData.append(name, fields[name]); });
  $.ajax({
    url: getBookUploadApiUrl(action),
    type: 'POST',
    // Every upload shows its own progress
    global: false,
    data: formData,
    processData: false,
    contentType: false,
    // They share the connection, so each one takes longer
    timeout: 1800000,
    success: onAnswer,
    error: function(xhr) {
      onAnswer({httpStatus: xhr.status, message: xhr.status === 413 ? 'Too big for the server' : 'Error'});
    }
  });
}

// The same, but a short break in the connection should not cost the whole file
function sendBookFile(action, fields, onAnswer, triesLeft) {
  var tries = triesLeft || BOOK_FILE_TRIES;
  postBookFile(action, fields, function(data) {
    if ((data.tryAgain || data.httpStatus === 0 || data.httpStatus >= 500) && tries > 1) {
      setTimeout(function() { sendBookFile(action, fields, onAnswer, tries - 1); }, 3000);
    } else {
      onAnswer(data);
    }
  });
}

// Cloudflare refuses a request above 100 MB, so a big file is sent as several requests, one after the other.
// The answer has the uploadId, with which the server puts the pieces together.
// With the same sentPieces object, a second call sends only the pieces that are still missing.
function sendInPieces(file, onProgress, onAnswer, sentPieces) {
  var sent = sentPieces || {};
  sent.uploadId = sent.uploadId || Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
  sent.count = sent.count || 0;

  function sendPiece() {
    var piece = sent.count;
    var from = piece * BOOK_PIECE_SIZE;
    onProgress(Math.min(from, file.size));
    if (from >= file.size) {
      onAnswer({status: 'SUCCESS', uploadId: sent.uploadId});
      return;
    }
    sendBookFile('upload-piece', {
      file: file.slice(from, from + BOOK_PIECE_SIZE),
      uploadId: sent.uploadId,
      size: file.size,
      piece: piece
    }, function(data) {
      if (isBookFileSaved(data)) {
        sent.count++;
        sendPiece();
      } else {
        onAnswer(data);
      }
    });
  }

  sendPiece();
}

function deleteVideo(lessonIndex, fileName, itemId) {
  var lesson = bookUploadState.lessons[lessonIndex];
  $.ajax({
    url: getBookUploadApiUrl('delete-video'),
    type: 'POST',
    contentType: APPLICATION_JSON_VALUE,
    data: JSON.stringify({
      sessionId: bookUploadState.sessionId,
      courseCode: bookUploadState.courseCode,
      courseName: bookUploadState.courseName,
      lessonFolder: lesson.folderName,
      fileName: fileName
    }),
    success: function(data) {
      if (data.status === 'Success' || data.status === 'SUCCESS') {
        Object.keys(bookVideosDone).forEach(function(key) {
          if (bookVideosDone[key] === lesson.folderName + '/' + fileName) delete bookVideosDone[key];
        });
        $('#' + itemId).remove();
        updateVideoCount(lessonIndex);
        scheduleBookUploadDraftSave();
      }
    }
  });
}

function updateVideoCount(lessonIndex) {
  var count = $('#videoList' + lessonIndex).children().not('.video-failed').length;
  $('#videoCount' + lessonIndex).text(count + ' video' + (count !== 1 ? 's' : ''));
}

// ===================== STEP 5: PREVIEW & UPLOAD =====================

function goToStep5() {
  buildStep5();
  showStep(5);
}

function buildStep5() {
  bookUploadState.uploadDone = false;
  var html =
    '<div class="p-3">'
      + '<h5 class="mb-3">Step 5: Preview & Upload</h5>'
      + '<div id="previewContent"><div class="text-center p-4"><i class="fa fa-spinner fa-spin fa-2x"></i><br/>Loading preview...</div></div>'
      + '<div class="d-flex justify-content-between mt-3">'
        + '<button class="btn btn-secondary" onclick="showStep(4);"><i class="fa fa-arrow-left"></i> Back</button>'
        + '<button class="btn btn-success btn-lg" id="confirmUploadBtn" onclick="confirmUpload();" disabled>'
          + '<i class="fa fa-cloud-upload"></i> Confirm & Upload to LMS</button>'
      + '</div>'
    + '</div>';
  $('#wizardStep5Container').html(html);

  $.ajax({
    url: getBookUploadApiUrl('preview'),
    type: 'POST',
    contentType: APPLICATION_JSON_VALUE,
    data: JSON.stringify({
      sessionId: bookUploadState.sessionId,
      courseCode: bookUploadState.courseCode,
      courseName: bookUploadState.courseName
    }),
    success: function(data) {
      if (data.status === 'SUCCESS') {
        renderPreviewContent(data);
        $('#confirmUploadBtn').prop('disabled', false);
        resumeLmsUpload();
      } else {
        $('#previewContent').html('<div class="alert alert-danger">Failed to load preview: ' + (data.message || '') + '</div>');
      }
    },
    error: function() {
      $('#previewContent').html('<div class="alert alert-danger">Error loading preview</div>');
    }
  });
}

function renderPreviewContent(data) {
  var thumbUrl = getThumbnailUrl();

  var html =
    '<div class="row mb-3">'
      + '<div class="col-md-3 text-center">'
        + '<img src="' + thumbUrl + '" style="max-width:100%;max-height:250px;border:2px solid #ddd;border-radius:8px;box-shadow:0 2px 8px rgba(0,0,0,0.1);">'
      + '</div>'
      + '<div class="col-md-9">'
        + '<table class="table table-sm" style="font-size:13px;">'
          + '<tr><td style="width:150px;"><b>Course Code</b></td><td>' + escapeHtml(data.courseCode) + '</td></tr>'
          + '<tr><td><b>Course Name</b></td><td>' + escapeHtml(data.courseName) + '</td></tr>'
          + '<tr><td><b>Course Folder</b></td><td><code>' + escapeHtml(data.courseFolder) + '</code></td></tr>'
          + '<tr><td><b>Book PDF</b></td><td>' + (data.hasBookPdf ? '<span class="text-success"><i class="fa fa-check-circle"></i> Present</span>' : '<span class="text-danger"><i class="fa fa-times-circle"></i> Missing</span>') + '</td></tr>'
          + '<tr><td><b>Thumbnail</b></td><td>' + (data.hasThumb ? '<span class="text-success"><i class="fa fa-check-circle"></i> Present</span>' : '<span class="text-danger"><i class="fa fa-times-circle"></i> Missing</span>') + '</td></tr>'
          + '<tr><td><b>Page Index</b></td><td>' + (data.hasPageTxt ? '<span class="text-success"><i class="fa fa-check-circle"></i> Present</span>' : '<span class="text-danger"><i class="fa fa-times-circle"></i> Missing</span>') + '</td></tr>'
          + '<tr><td><b>Book Pages</b></td><td>' + data.pageCount + ' PNG images</td></tr>'
          + '<tr><td><b>Lessons</b></td><td>' + (data.lessons ? data.lessons.length : 0) + ' entries</td></tr>'
        + '</table>'
      + '</div>'
    + '</div>';

  if (data.lessons && data.lessons.length > 0) {
    html += '<h6 class="mb-2"><i class="fa fa-list"></i> Lesson Structure</h6>'
      + '<div style="overflow-x:auto;">'
      + '<table class="table table-bordered table-sm" style="font-size:12px;">'
        + '<thead class="thead-light">'
          + '<tr><th>#</th><th>Folder</th><th>Lesson Name</th><th>Pages</th><th>Type</th><th>Progress</th><th>Grading</th><th>Days</th><th>Resources</th></tr>'
        + '</thead><tbody>';

    for (var i = 0; i < data.lessons.length; i++) {
      var lesson = data.lessons[i];
      var typeIcon = getLessonTypeIcon(lesson.lessonType);
      var typeLabel = getLessonTypeLabel(lesson.lessonType);
      var bgColor = lesson.lessonType === 'H' ? '#fff3cd' : (lesson.lessonType === 'T' ? '#f8d7da' : '');
      var resources = lesson.resources || [];
      var resourceHtml = resources.length > 0 ? resources.join(', ') : '<span class="text-muted">-</span>';

      html += '<tr style="background:' + bgColor + ';">'
        + '<td>' + (i + 1) + '</td>'
        + '<td><code>' + escapeHtml(lesson.folderName) + '</code></td>'
        + '<td><i class="fa ' + typeIcon + '"></i> ' + escapeHtml(lesson.lessonName) + '</td>'
        + '<td>' + escapeHtml(lesson.startPage) + ' ~ ' + escapeHtml(lesson.endPage) + '</td>'
        + '<td><span class="badge badge-secondary">' + typeLabel + '</span></td>'
        + '<td class="text-center">' + (lesson.eligibleProgress === 'Y' ? '<i class="fa fa-check text-success"></i>' : '-') + '</td>'
        + '<td class="text-center">' + (lesson.eligibleGrading === 'Y' ? '<i class="fa fa-check text-success"></i>' : '-') + '</td>'
        + '<td>' + lesson.completionDays + '</td>'
        + '<td style="font-size:11px;">' + resourceHtml + '</td>'
      + '</tr>';
    }
    html += '</tbody></table></div>';
  }

  html += '<div class="mt-3 p-2" style="background:#f8f9fa;border-radius:5px;">'
    + '<label><b>Upload options:</b></label><br/>'
    + '<label class="mr-3"><input type="checkbox" id="optResourceUpload" checked> Upload resources to AWS</label>'
  + '</div>';

  $('#previewContent').html(html);
}

function renderDomainCopyProgress(data) {
  if (!data.domainCopyProgress || !data.domainCopyProgress.length) {
    return '';
  }
  bookUploadState.sourceCourseId = data.sourceCourseId || bookUploadState.sourceCourseId;
  bookUploadState.domain2CourseId = data.domain2CourseId || bookUploadState.domain2CourseId;
  bookUploadState.domain5CourseId = data.domain5CourseId || bookUploadState.domain5CourseId;

  var html = '<div class="mt-3"><h6><i class="fa fa-sitemap"></i> Domain Copy Progress</h6>'
    + '<div class="list-group" id="domainCopyProgressList">';
  for (var i = 0; i < data.domainCopyProgress.length; i++) {
    var step = data.domainCopyProgress[i];
    var icon = 'fa-clock-o text-muted';
    var badge = 'badge-secondary';
    if (step.status === 'SUCCESS') {
      icon = 'fa-check-circle text-success';
      badge = 'badge-success';
    } else if (step.status === 'FAILED') {
      icon = 'fa-times-circle text-danger';
      badge = 'badge-danger';
    } else if (step.status === 'SKIPPED') {
      icon = 'fa-minus-circle text-muted';
      badge = 'badge-secondary';
    }
    html += '<div class="list-group-item py-2">'
      + '<div class="d-flex justify-content-between align-items-center">'
        + '<span><i class="fa ' + icon + '"></i> ' + escapeHtml(step.label || step.step) + '</span>'
        + '<span class="badge ' + badge + '">' + escapeHtml(step.status) + '</span>'
      + '</div>';
    if (step.courseId) {
      html += '<small class="text-muted">Course ID: ' + step.courseId + '</small><br/>';
    }
    if (step.message) {
      html += '<small>' + escapeHtml(step.message) + '</small>';
    }
    html += '</div>';
  }
  html += '</div>';

  var hasFailedCopy = data.domainCopyProgress.some(function(s) {
    return s.status === 'FAILED' || s.status === 'SKIPPED';
  });
  if (hasFailedCopy && bookUploadState.sourceCourseId) {
    html += '<button class="btn btn-warning btn-sm mt-2" id="retryDomainCopyBtn" onclick="retryDomainCopy();">'
      + '<i class="fa fa-refresh"></i> Retry Failed Domain Copies (2 &amp; 5)</button>';
  }
  html += '</div>';
  return html;
}

function handleUploadResponse(data) {
  $('#lmsUploadProgress, #previewContent > .upload-error').remove();
  bookUploadState.uploadDone = String(data.status).toUpperCase() === 'SUCCESS';
  updateWizardStepsBar();
  var isFullSuccess = data.status === 'Success' || data.status === 'SUCCESS';
  var isPartial = data.status === 'PARTIAL_SUCCESS';

  if (isFullSuccess || isPartial) {
    var alertClass = isFullSuccess ? 'alert-success' : 'alert-warning';
    var title = isFullSuccess ? 'Upload Successful!' : 'Partial Success — Action Required';
    var icon = isFullSuccess ? 'fa-check-circle' : 'fa-exclamation-triangle';

    $('#previewContent').html(
      '<div class="alert ' + alertClass + ' text-center">'
        + '<i class="fa ' + icon + '" style="font-size:48px;"></i>'
        + '<h4 class="mt-2">' + title + '</h4>'
        + '<p>' + escapeHtml(data.message || '') + '</p>'
      + '</div>'
      + renderDomainCopyProgress(data)
    );

    if (isFullSuccess) {
      $('#confirmUploadBtn').html('<i class="fa fa-check"></i> Upload Complete')
        .removeClass('btn-success').addClass('btn-outline-success');
    } else {
      $('#confirmUploadBtn').prop('disabled', false)
        .html('<i class="fa fa-cloud-upload"></i> Retry Upload');
    }
    loadBookUploadDraftsList();
    loadBookUploadResultsList();
    return;
  }

  if (data.status === 'VALIDATION_FAILED') {
    $('#previewContent').prepend(
      '<div class="alert alert-warning upload-error">'
        + '<i class="fa fa-exclamation-triangle"></i> <b>Validation Failed:</b> ' + escapeHtml(data.message || '')
      + '</div>'
    );
  } else {
    $('#previewContent').prepend(
      '<div class="alert alert-danger upload-error"><i class="fa fa-times-circle"></i> ' + escapeHtml(data.message || 'Upload failed') + '</div>'
    );
  }
  $('#confirmUploadBtn').prop('disabled', false).html('<i class="fa fa-cloud-upload"></i> Retry Upload');
  $('#retryDomainCopyBtn').prop('disabled', false)
    .html('<i class="fa fa-refresh"></i> Retry Failed Domain Copies (2 &amp; 5)');
  loadBookUploadResultsList();
}

function retryDomainCopy() {
  if (!bookUploadState.sourceCourseId) {
    showMessage(true, 'Source course ID not available. Cannot retry.');
    return;
  }
  $('#retryDomainCopyBtn').prop('disabled', true).html('<i class="fa fa-spinner fa-spin"></i> Retrying...');

  startLmsUpload('retry-domain-copy', {
    sourceCourseId: bookUploadState.sourceCourseId,
    domain2CourseId: bookUploadState.domain2CourseId,
    sessionId: bookUploadState.sessionId,
    courseCode: bookUploadState.courseCode,
    courseName: bookUploadState.courseName,
    domainId: bookUploadState.domainId
  });
}

function confirmUpload() {
  askBookUpload('Are you sure you want to upload this course to the LMS? This action cannot be undone.',
    'fa-cloud-upload', confirmUploadFinal);
}

function confirmUploadFinal() {
  startLmsUpload('confirm-upload', {
    sessionId: bookUploadState.sessionId,
    courseCode: bookUploadState.courseCode,
    courseName: bookUploadState.courseName,
    domainid: bookUploadState.domainId,
    resourceUpload: $('#optResourceUpload').is(':checked')
  });
}

// In the order of the server, which tells the key of the step it is at
var LMS_UPLOAD_STEPS = [
  {key: 'FILES', label: 'Preparing the book files'},
  {key: 'CHECK', label: 'Checking the book'},
  {key: 'LESSONS', label: 'Saving the course, lessons and videos'},
  {key: 'PAGES', label: 'Uploading the page images'},
  {key: 'COPY', label: 'Copying the course to Domain 2 and 5'}
];

// The server answers at once and uploads in the background. Starting a course that is being uploaded
// already does not upload it twice: the server answers with the upload that is running.
function startLmsUpload(path, request) {
  $('#confirmUploadBtn').prop('disabled', true).html('<i class="fa fa-spinner fa-spin"></i> Uploading...');
  $.ajax({
    url: getBookUploadApiUrl(path),
    type: 'POST',
    contentType: APPLICATION_JSON_VALUE,
    timeout: 60000,
    data: JSON.stringify(request),
    success: function(data) {
      if (data.status === 'PROCESSING') {
        followLmsUpload(data);
      } else {
        handleUploadResponse(data);
      }
    },
    error: function() {
      handleUploadResponse({status: 'FAILED', message: 'The server did not answer. Please try again.'});
    }
  });
}

// Shows the status of an upload that is running, also after the page was left or loaded again
function resumeLmsUpload() {
  var courseCode = bookUploadState.courseCode;
  $.ajax({
    url: getBookUploadApiUrl('job-status'),
    type: 'GET',
    global: false,
    cache: false,
    data: {sessionId: bookUploadState.sessionId, courseCode: courseCode, job: 'upload'},
    success: function(data) {
      if (bookUploadState.courseCode !== courseCode || $('#lmsUploadProgress').length) return;
      if (data.status === 'PROCESSING') {
        followLmsUpload(data);
      } else {
        checkStoredUploadResultForCurrentCourse();
      }
    },
    error: checkStoredUploadResultForCurrentCourse
  });
}

function followLmsUpload(started) {
  var selectedCourse = bookUploadState.courseCode;
  $('#lmsUploadProgress, #previewContent > .upload-error').remove();
  var box = $('<div id="lmsUploadProgress" class="alert alert-info" role="status"></div>');
  $('#previewContent').prepend(box);
  $('#confirmUploadBtn').prop('disabled', true).html('<i class="fa fa-spinner fa-spin"></i> Uploading...');
  renderLmsUploadProgress(box, started);

  waitForBookUploadJob({
    job: 'upload',
    sessionId: bookUploadState.sessionId || '',
    courseCode: started.courseCode,
    isWanted: function() {
      return $.contains(document, box[0]) && bookUploadState.courseCode === selectedCourse;
    },
    onProgress: function(data) {
      renderLmsUploadProgress(box, data);
    },
    onSuccess: handleUploadResponse,
    onError: function(message, data) {
      handleUploadResponse(data.status && data.status !== 'PROCESSING' ? data : {
        status: 'FAILED',
        message: 'The server is not answering. The upload may still be running: open Step 5 again to see its status.'
      });
    }
  });
}

function renderLmsUploadProgress(box, data) {
  var keys = LMS_UPLOAD_STEPS.map(function(step) { return step.key; });
  var current = Math.max(0, keys.indexOf(data.step));
  var seconds = data.seconds || 0;
  var html = '<div class="d-flex justify-content-between mb-2">'
    + '<b>Uploading to the LMS: step ' + (current + 1) + ' of ' + keys.length + '</b>'
    + '<span>' + Math.floor(seconds / 60) + ' min ' + (seconds % 60) + ' s</span></div>';
  LMS_UPLOAD_STEPS.forEach(function(step, index) {
    var icon = index < current ? 'fa-check-circle text-success'
      : index === current ? 'fa-spinner fa-spin' : 'fa-circle-o text-muted';
    html += '<div class="' + (index === current ? 'font-weight-bold' : '') + '">'
      + '<i class="fa ' + icon + '" style="width:20px;"></i> ' + step.label + '</div>';
  });
  box.html(html + '<small class="d-block mt-2">The upload goes on when you close this page. '
    + 'The result is shown in the list in Step 1.</small>');
}

function showAllPages() {
  var container = $('#pagePreviewStrip');
  container.empty();
  renderPagePreviewStrip(bookUploadState.sessionId, bookUploadState.courseCode, bookUploadState.totalPages);
}
