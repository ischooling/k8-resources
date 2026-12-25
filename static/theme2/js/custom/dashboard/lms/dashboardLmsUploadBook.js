var bookUploadState = {
  sessionId: '',
  courseCode: '',
  courseName: '',
  totalPages: 0,
  currentStep: 1,
  lessons: [],
  domainId: 1,
  pdfUploaded: false,
  lessonsSaved: false
};

var bookUploadDraftSaveTimer = null;
var bookUploadDraftSaving = false;
var bookUploadResumingDraft = false;
var bookUploadDrafts = [];
var bookUploadResultsCache = [];

var BOOK_UPLOAD_STEP_LABELS = {
  1: 'Course Details',
  2: 'Book Files',
  3: 'Lessons',
  4: 'Videos',
  5: 'Check and Upload'
};

var LESSON_TYPES = [
  {code: 'C', label: 'Cover'},
  {code: 'P', label: 'Preface'},
  {code: 'I', label: 'Table of Content'},
  {code: 'H', label: 'Heading'},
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

// ===================== SMALL PARTS OF THE PAGE =====================

var BOOK_UPLOAD_STATUS = {
  SUCCESS: {label: 'Uploaded', color: 'success'},
  PARTIAL_SUCCESS: {label: 'Not in every domain', color: 'warning'},
  VALIDATION_FAILED: {label: 'Needs a correction', color: 'danger'},
  FAILED: {label: 'Not uploaded', color: 'danger'}
};

// News that nobody has to act on. It goes away by itself.
function showBookDone(text) {
  $('.book-toast').remove();
  var toast = $('<div class="book-toast" role="status"><i class="fa fa-check-circle" aria-hidden="true"></i><span></span></div>');
  toast.children('span').text(text);
  $('body').append(toast);
  setTimeout(function() { toast.remove(); }, 5000);
}

// Stays until it is closed. showMessage() of the dashboard closes after 1.5 seconds, too soon to read what to do.
function showBookError(text) {
  bookUploadOnYes = null;
  openBookPopup(text, '', 'fa-exclamation-triangle', true);
}

// The popup of the dashboard in the style of this page. Without a call it only has a Close button.
function openBookPopup(text, call, icon, isDanger) {
  var popup = $('#remarksresetDelete');
  var state = popup.data('bs.modal');
  if (state && state._isTransitioning && !state._isShown) {
    // It is still closing after the last question and would not open now
    popup.one('hidden.bs.modal', function() { openBookPopup(text, call, icon, isDanger); });
    return;
  }
  showWarningMessage(escapeHtml(text), call);
  // It always shows a bin, so the other messages bring their own icon
  popup.find('.delete-modal i').attr('class', 'fa ' + icon + ' fa-4x');
  if (!popup.hasClass('book-popup')) {
    // Its red is written in the elements, where uploadBooks.css cannot change it. The other pages get it back.
    var changed = popup.find('.modal-header, #warningMessage, .delete-modal i, #resetDeleteErrorWarningYes').map(function() {
      var old = {element: this, color: this.style.color, border: this.style.border, background: this.style.background,
        'background-color': this.style.backgroundColor};
      $(this).css({color: '', border: '', background: ''});
      return old;
    }).get();
    popup.one('hidden.bs.modal', function() {
      popup.removeClass('book-popup is-danger').find('.delete-modal i').attr('class', 'fa fa-trash fa-4x');
      changed.forEach(function(old) {
        ['color', 'border', 'background', 'background-color'].forEach(function(name) {
          if (old[name]) old.element.style.setProperty(name, old[name], old.element.id === 'warningMessage' ? '' : 'important');
        });
      });
    });
  }
  popup.addClass('book-popup').toggleClass('is-danger', !!isDanger);
}

function bookCount(count, word) {
  return count + ' ' + word + (count === 1 ? '' : 's');
}

function bookFileSize(file) {
  return (file.size / (1024 * 1024)).toFixed(1) + ' MB';
}

function bookTime(seconds) {
  return (seconds >= 60 ? Math.floor(seconds / 60) + ' min ' : '') + (seconds % 60) + ' s';
}

function bookListNote(text) {
  return '<div class="book-empty">' + escapeHtml(text) + '</div>';
}

function bookListError(text, tryAgain) {
  return '<div class="alert alert-danger"><div class="book-row"><span>' + escapeHtml(text) + '</span>'
    + '<button type="button" class="btn btn-sm btn-primary" onclick="' + tryAgain + '();"><i class="fa fa-refresh"></i> Try Again</button></div></div>';
}

function bookResultHtml(type, icon, title, text, extraHtml) {
  return '<div class="alert alert-' + type + ' mb-3" role="' + (type === 'success' ? 'status' : 'alert') + '"><div class="book-result"><i class="fa ' + icon + '" aria-hidden="true"></i>'
    + '<div><b>' + escapeHtml(title) + '</b><div>' + escapeHtml(text) + '</div>' + (extraHtml || '') + '</div></div></div>';
}

function bookFactHtml(label, valueHtml) {
  return '<dt>' + label + '</dt><dd>' + valueHtml + '</dd>';
}

function bookStepHead(step, intro) {
  return '<h5>Step ' + step + ' of 5: ' + escapeHtml(BOOK_UPLOAD_STEP_LABELS[step]) + '</h5><p class="book-step-intro">' + escapeHtml(intro) + '</p>';
}

function bookStepNav(backCall, nextHtml) {
  return '<div class="book-nav">'
    + (backCall ? '<button type="button" class="btn btn-secondary book-back" onclick="' + backCall + '"><i class="fa fa-arrow-left"></i> Back</button>' : '<span></span>')
    + nextHtml + '</div>';
}

function showBookFieldError(id, text) {
  $('#' + id).toggleClass('is-invalid', !!text).attr('aria-invalid', String(!!text));
  $('#' + id + 'Error').text(text);
}

function showLessonsError(text) {
  $('#lessonsError').text(text).show();
}

// Either the lists or the steps
function showBookUploadWizard(open) {
  $('#bookUploadLists').toggle(!open);
  $('#bookUploadWizardSection').toggle(open);
  scrollToBookPage();
}

function scrollToBookPage() {
  var page = $('#bookUploadHome:visible').closest('.book-page');
  if (page.length && $(window).scrollTop() > page.offset().top) {
    $('html, body').scrollTop(page.offset().top - 16);
  }
}

// What runs, goes on: Continue in the list of drafts opens the same book again
function closeBookUploadWizard() {
  var close = function() {
    if (bookUploadState.viewOnly || bookUploadState.uploadDone) resetWizard();
    showBookUploadWizard(false);
    loadBookUploadDraftsList();
    loadBookUploadResultsList();
  };
  if (bookUploadState.currentStep === 4) {
    leaveVideoStep(close);
  } else {
    close();
  }
}

// Before another book is opened
function saveWaitingBookUploadDraft() {
  if (!bookUploadDraftSaveTimer) return;
  clearTimeout(bookUploadDraftSaveTimer);
  bookUploadDraftSaveTimer = null;
  saveBookUploadDraft(false);
}

// The PDF is there: its thumbnail and its first pages
function bookFilesHtml(thumbnailCaption) {
  return '<div class="alert alert-success"><div class="book-row">'
      + '<span><i class="fa fa-check-circle"></i> <b>The book is ready:</b> ' + bookCount(bookUploadState.totalPages, 'page') + '</span>'
      + '<button type="button" class="btn btn-sm btn-secondary" onclick="chooseOtherBookFiles();"><i class="fa fa-refresh"></i> Use Other Files</button>'
    + '</div></div>'
    + '<div class="row mb-3">'
      + '<div class="col-md-3 mb-3 mb-md-0">' + thumbnailCardHtml(thumbnailCaption) + '</div>'
      + '<div class="col-md-9"><div class="card h-100"><div class="card-body">'
        + '<h6>Pages</h6><div class="book-hint mb-2">Click a page to see it larger</div>'
        + '<div id="pagePreviewStrip" class="book-pages"></div>'
      + '</div></div></div>'
    + '</div>';
}

function chooseOtherBookFiles() {
  askBookUpload('Use other files for this book? The lessons have to be checked and the videos added again.', 'fa-refresh', reUploadPdf);
}

function pagePictureHtml(page) {
  return '<button type="button" onclick="previewPageFullSize(' + page + ');" aria-label="Show page ' + page + ' larger">'
    + '<img src="' + getPageImageUrl(page) + '" alt="">Page ' + page + '</button>';
}

function showVideoSection(lessonIndex, open) {
  $('#videoSection' + lessonIndex).toggle(open);
  $('#videoHead' + lessonIndex).attr('aria-expanded', String(open));
}

// The first span has the name and the last one the status
function videoRowHtml(itemId, name, statusHtml) {
  return '<div id="' + itemId + '" class="book-video"><i class="fa fa-video-camera" aria-hidden="true"></i>'
    + '<span class="book-video-name">' + escapeHtml(name) + '</span>'
    + '<span class="book-actions" role="status">' + statusHtml + '</span></div>';
}

function savedVideoHtml(lessonIndex, fileName, itemId) {
  return '<span class="text-success"><i class="fa fa-check"></i> Saved</span>'
    + playVideoButtonHtml(lessonIndex, fileName)
    + '<button type="button" class="btn btn-sm btn-icon btn-outline-danger" title="Remove" aria-label="Remove ' + escapeHtml(fileName) + '" onclick="deleteVideo(' + lessonIndex
      + ',\'' + escapeHtml(fileName).replace(/'/g, "\\'") + '\',\'' + itemId + '\');"><i class="fa fa-trash"></i></button>';
}

// Filled in place, so that Previous and Next do not close the popup
function showBookPageInPopup(page) {
  var button = function(number, html) {
    return '<button type="button" class="btn btn-secondary" onclick="showBookPageInPopup(' + number + ');"'
      + (number < 1 || number > bookUploadState.totalPages ? ' disabled' : '') + '>' + html + '</button>';
  };
  $('#pagePreviewModal .modal-content').html(
    '<div class="modal-header"><h5 id="pagePreviewTitle">Page ' + page + ' of ' + bookUploadState.totalPages + '</h5>'
      + '<button type="button" class="close" data-dismiss="modal" aria-label="Close">&times;</button></div>'
    + '<div class="modal-body text-center"><img src="' + getPageImageUrl(page) + '" alt="Page ' + page + '" style="max-width:100%;"></div>'
    + '<div class="modal-footer">' + button(page - 1, '<i class="fa fa-arrow-left"></i> Previous')
      + button(page + 1, 'Next <i class="fa fa-arrow-right"></i>') + '</div>');
}

// ===================== MAIN RENDER =====================

function getUploadBookContent() {
  return '<div class="main-card mb-3 card book-page">'
    + '<div class="card-header">'
      + '<i class="fa fa-cloud-upload" aria-hidden="true"></i>'
      + '<div><h5>Upload Books</h5><div>Add new books to the LMS and change the books that are there</div></div>'
    + '</div>'
    + '<div class="card-body">'
      + '<div id="bookEditSection" style="display:none;"></div>'
      + '<div id="bookUploadHome">'
        + '<div id="bookUploadLists">'
          + '<div class="book-block book-start">'
            + '<div><h6>Upload a new book</h6>'
              + '<div class="book-hint">5 short steps. Your work is saved as a draft, so you can stop at any time and go on later.</div></div>'
            + '<button type="button" class="btn btn-primary" onclick="startNewBookUpload();"><i class="fa fa-plus"></i> Upload New Book</button>'
          + '</div>'
          + '<div id="bookUploadDraftsSection" class="book-block">'
            + '<div class="book-head"><div><h6>Drafts</h6><div class="book-hint">Books that are started, but not in the LMS yet</div></div></div>'
            + '<div id="bookUploadDraftsList">' + bookListNote('Loading the drafts...') + '</div>'
          + '</div>'
          + '<div id="bookUploadResultsSection" class="book-block">'
            + '<div class="book-head"><div><h6>Uploaded books</h6><div class="book-hint">The books that were uploaded on this page</div></div></div>'
            + '<div id="bookUploadResultsList">' + bookListNote('Loading the uploaded books...') + '</div>'
          + '</div>'
          + getBookEditSearchHtml()
        + '</div>'
        + '<div id="bookUploadWizardSection" style="display:none;">'
          + '<div class="book-head"><div><h5 id="bookUploadTitle"></h5><div class="book-hint" id="bookUploadSubtitle"></div></div>'
            + '<button type="button" class="btn btn-secondary" onclick="closeBookUploadWizard();"><i class="fa fa-th-list"></i> All Books</button></div>'
          + getWizardStepsBar()
          + '<div id="wizardStep1Container"></div>'
          + '<div id="wizardStep2Container" style="display:none;"></div>'
          + '<div id="wizardStep3Container" style="display:none;"></div>'
          + '<div id="wizardStep4Container" style="display:none;"></div>'
          + '<div id="wizardStep5Container" style="display:none;"></div>'
        + '</div>'
      + '</div>'
    + '</div>'
  + '</div>';
}

function getWizardStepsBar() {
  var html = '<ol class="book-steps" aria-label="Upload steps">';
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
    el.find('.book-step-status').text(done ? 'Done' : (current ? 'You are here' : 'To do'));
  }
  // An upload that is only looked at has no steps
  $('.book-steps').toggle(!bookUploadState.viewOnly);
  var hasBook = !!bookUploadState.courseCode;
  $('#bookUploadTitle').text(hasBook ? bookUploadState.courseCode : 'Upload a New Book');
  $('#bookUploadSubtitle').text(hasBook ? bookUploadState.courseName : '');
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
  scrollToBookPage();
}

function initUploadBookWizard() {
  buildStep1();
  buildStep2();
  showStep(1);
  loadBookUploadDraftsList();
  loadBookUploadResultsList();
}

function startNewBookUpload() {
  saveWaitingBookUploadDraft();
  resetWizard();
  showBookUploadWizard(true);
  $('#bookCourseCode').trigger('focus');
}

function resetWizard() {
  bookUploadResumingDraft = false;
  bookUploadState = {
    sessionId: '', courseCode: '', courseName: '', totalPages: 0,
    currentStep: 1, lessons: [], domainId: 1, pdfUploaded: false, lessonsSaved: false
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
    bookUploadDraftSaveTimer = null;
    saveBookUploadDraft(false);
  }, 1500);
}

function saveBookUploadDraft(showToast) {
  // A book that is uploaded or only looked at is not a draft
  if (bookUploadDraftSaving || bookUploadResumingDraft || bookUploadState.viewOnly || bookUploadState.uploadDone) {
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
        showBookDone('Draft saved');
      }
      if (data.deleted) {
        showBookError(data.message);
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
        container.html(bookListError('The drafts could not be loaded.', 'loadBookUploadDraftsList'));
        return;
      }
      renderBookUploadDraftsList(data.drafts || []);
    },
    error: function() {
      container.html(bookListError('The drafts could not be loaded.', 'loadBookUploadDraftsList'));
    }
  });
}

function renderBookUploadDraftsList(drafts) {
  var container = $('#bookUploadDraftsList');
  bookUploadDrafts = drafts;
  if (!drafts.length) {
    container.html(bookListNote('No drafts. A book you start is saved here by itself.'));
    return;
  }

  var html = '<div class="list-group">';
  for (var i = 0; i < drafts.length; i++) {
    var d = drafts[i];
    var step = d.currentStep || 1;
    var info = [d.isEdit ? 'Changes that are not in the LMS yet' : 'Step ' + step + ' of 5: ' + (BOOK_UPLOAD_STEP_LABELS[step] || '')];
    if (d.pdfUploaded && d.totalPages) info.push(bookCount(d.totalPages, 'page'));
    if (d.lessons && d.lessons.length) info.push(bookCount(d.lessons.length, 'lesson'));
    if (d.updatedAt) info.push('Saved ' + formatBookUploadDraftDate(d.updatedAt));

    html += '<div class="list-group-item"><div class="book-row">'
      + '<div class="book-row-text">'
        + '<b>' + escapeHtml(d.courseCode || 'No code') + '</b> ' + escapeHtml(d.courseName || '')
        + (d.isEdit ? ' <span class="badge badge-warning">Edit</span>' : '')
        + '<div class="book-hint">' + escapeHtml(info.join(' · ')) + '</div>'
      + '</div>'
      + '<div class="book-actions">'
        + '<button type="button" class="btn btn-sm btn-primary" data-code="' + escapeHtml(d.courseCode) + '" onclick="'
          + (d.isEdit ? 'openBookEdit($(this).attr(\'data-code\'));' : 'resumeBookUploadDraft(\'' + escapeHtml(d.sessionId) + '\');') + '">'
          + 'Continue <i class="fa fa-arrow-right"></i></button>'
        + '<button type="button" class="btn btn-sm btn-icon btn-outline-danger" title="Delete this draft" aria-label="Delete the draft of ' + escapeHtml(d.courseCode)
          + '" onclick="deleteBookUploadDraft(\'' + escapeHtml(d.sessionId) + '\', true);"><i class="fa fa-trash"></i></button>'
      + '</div>'
    + '</div></div>';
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
  var pager = $('<div class="book-pager"><span class="book-hint" aria-live="polite"></span>'
    + '<div class="book-actions"><button type="button" class="btn btn-sm btn-secondary">Previous</button>'
    + '<button type="button" class="btn btn-sm btn-secondary">Next</button></div></div>');
  var buttons = pager.find('button');

  function show(page) {
    page = Math.max(0, Math.min(page, pageCount - 1));
    container.data('page', page);
    var start = page * pageSize;
    rows.each(function(i) {
      $(this).toggle(i >= start && i < start + pageSize);
    });
    pager.find('span').text((start + 1) + ' to ' + Math.min(start + pageSize, rows.length) + ' of ' + rows.length);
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
    return new Date(isoStr).toLocaleString(undefined, {dateStyle: 'medium', timeStyle: 'short'});
  } catch (e) {
    return isoStr;
  }
}

function resumeBookUploadDraft(sessionId) {
  // It is still open, maybe with an upload that is running
  if (sessionId === bookUploadState.sessionId && !bookUploadState.viewOnly) {
    showBookUploadWizard(true);
    return;
  }
  saveWaitingBookUploadDraft();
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
        showBookError(data.message || 'The draft could not be opened. Please try again.');
        loadBookUploadDraftsList();
      }
    },
    error: function() {
      customLoader(false);
      showBookError('The draft could not be opened. Please check your internet connection and try again.');
    }
  });
}

function applyBookUploadDraft(draft) {
  bookUploadResumingDraft = true;

  bookUploadState.sessionId = draft.sessionId || '';
  bookUploadState.viewOnly = false;
  bookUploadState.uploadDone = false;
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
  showBookUploadWizard(true);
}

function restoreStep2FromDraft() {
  $('#pdfDropZone').hide();
  $('#pdfUploadProgress').hide();
  $('#step2NextBtn').prop('disabled', false);
  $('#pdfUploadResult').html(bookFilesHtml('Thumbnail of the book')).show();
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
      var itemId = 'video_restored_' + lessonIndex + '_' + f;
      listEl.append(videoRowHtml(itemId, files[f], savedVideoHtml(lessonIndex, files[f], itemId)));
    }
    updateVideoCount(lessonIndex);
    showVideoSection(lessonIndex, true);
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
        $('#bookUploadResultsList').html(bookListError('The uploaded books could not be loaded.', 'loadBookUploadResultsList'));
      }
    },
    error: function() {
      $('#bookUploadResultsList').html(bookListError('The uploaded books could not be loaded.', 'loadBookUploadResultsList'));
    }
  });
}

function renderBookUploadResultsList(results) {
  bookUploadResultsCache = results || [];
  if (!bookUploadResultsCache.length) {
    $('#bookUploadResultsList').html(bookListNote('No book was uploaded yet.'));
    return;
  }

  var html = '<div class="list-group">';
  for (var i = 0; i < bookUploadResultsCache.length; i++) {
    var r = bookUploadResultsCache[i];
    var status = BOOK_UPLOAD_STATUS[String(r.uploadStatus).toUpperCase()] || {label: 'Not known', color: 'secondary'};
    var courseIds = [];
    if (r.sourceCourseId) courseIds.push('Domain 1: ' + r.sourceCourseId);
    if (r.domain2CourseId) courseIds.push('Domain 2: ' + r.domain2CourseId);
    if (r.domain5CourseId) courseIds.push('Domain 5: ' + r.domain5CourseId);
    var button = function(name, icon, label, color) {
      return '<button type="button" class="btn btn-sm btn-' + color + ' ' + name + '" data-result-index="' + i + '">'
        + '<i class="fa ' + icon + '"></i> ' + label + '</button>';
    };

    html += '<div class="list-group-item"><div class="book-row">'
      + '<div class="book-row-text">'
        + '<b>' + escapeHtml(r.courseCode) + '</b> ' + escapeHtml(r.courseName)
          + ' <span class="badge badge-' + status.color + '">' + status.label + '</span>'
        + '<div class="book-hint">' + escapeHtml(formatBookUploadDraftDate(r.updatedAt))
          + (courseIds.length ? ' · Course IDs: ' + courseIds.join(', ') : '') + '</div>'
      + '</div>'
      + '<div class="book-actions">'
        + (status.color === 'success'
          ? button('btn-edit-uploaded-book', 'fa-pencil', 'Edit', 'primary') : '')
        + button('btn-view-upload-result', 'fa-eye', 'Details', 'outline-primary')
      + '</div>'
    + '</div></div>';
  }
  html += '</div>';
  $('#bookUploadResultsList').html(html);
  paginateBookUploadList($('#bookUploadResultsList'));

  function onBook(button, open) {
    $('#bookUploadResultsList').off('click', button).on('click', button, function() {
      var item = bookUploadResultsCache[parseInt($(this).attr('data-result-index'), 10)];
      if (item) open(item);
    });
  }
  onBook('.btn-view-upload-result', function(item) { viewBookUploadResult(item.courseCode, item.courseName); });
  onBook('.btn-edit-uploaded-book', function(item) { openBookEdit(item.courseCode); });
}

function thumbnailFileError(file) {
  return file.type !== 'image/jpeg' && file.type !== 'image/png' ? 'This file is not a picture that can be used. Please choose a JPG or PNG file.' : '';
}

function applyUploadResultToState(result) {
  if (!result) return;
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
        showBookError(data.message || 'The details of this upload were not found.');
        return;
      }
      var result = data.uploadResult;
      // The book that was open is saved first. The one that is viewed is not a draft and must not become one.
      saveWaitingBookUploadDraft();
      resetWizard();
      bookUploadState.viewOnly = true;
      bookUploadState.courseCode = result.courseCode;
      bookUploadState.courseName = result.courseName;
      applyUploadResultToState(result);
      buildStep5FromStoredResult(result);
      showStep(5);
      showBookUploadWizard(true);
    },
    error: function() {
      showBookError('The details of this upload could not be loaded. Please try again.');
    }
  });
}

function buildStep5FromStoredResult(result) {
  $('#wizardStep5Container').html(
    '<div id="previewContent"></div>'
    + '<div class="book-nav">'
      + '<button type="button" class="btn btn-secondary" onclick="closeBookUploadWizard();"><i class="fa fa-arrow-left"></i> Back</button>'
      + (result.uploadStatus === 'PARTIAL_SUCCESS' ? '<button type="button" class="btn btn-success" id="confirmUploadBtn"></button>' : '')
    + '</div>');
  handleUploadResponse({
    status: result.uploadStatus,
    message: result.message,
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
        domainCopyProgress: r.domainCopyProgress
      });
    }
  });
}

var bookUploadOnYes = null;

// The Yes/No popup of the dashboard
function askBookUpload(question, icon, onYes) {
  bookUploadOnYes = onYes;
  openBookPopup(question, 'runBookUploadOnYes()', icon, icon === 'fa-trash' || icon === 'fa-undo');
}

// Only once, also when Yes is clicked twice while the popup closes
function runBookUploadOnYes() {
  var onYes = bookUploadOnYes;
  bookUploadOnYes = null;
  if (onYes) onYes();
}

function deleteBookUploadDraft(sessionId, deleteTempFiles) {
  var draft = bookUploadDrafts.filter(function(item) { return item.sessionId === sessionId; })[0] || {};
  askBookUpload(draft.isEdit ? 'Delete the changes to ' + draft.courseCode + ' that are not in the LMS yet? The book itself stays as it is.'
    : 'Delete the draft of ' + (draft.courseCode || 'this book') + '? Its PDF, lessons and videos are deleted too. This cannot be undone.', 'fa-trash', function() {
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
          resetWizard();
        }
        showBookDone('The draft is deleted.');
      } else {
        showBookError(data.message || 'The draft could not be deleted. Please try again.');
      }
      loadBookUploadDraftsList();
    },
    error: function() {
      loadBookUploadDraftsList();
      showBookError('The draft could not be deleted. Please check your internet connection and try again.');
    }
  });
}

// ===================== STEP 1: COURSE INFO =====================

function buildStep1() {
  var field = function(id, label, hint, input) {
    return '<div class="col-md-4 mb-2"><label for="' + id + '">' + label + '</label>' + input
      + '<div class="book-hint">' + hint + '</div><div class="book-error" id="' + id + 'Error" role="alert"></div></div>';
  };
  $('#wizardStep1Container').html(
    bookStepHead(1, 'Type the code and the name exactly as they should be in the LMS. All files of the book are named after the code.')
    + '<div class="row">'
      + field('bookCourseCode', 'Course code', 'For example MSSS-07-V3',
        '<input type="text" id="bookCourseCode" class="form-control" autocomplete="off" value="' + escapeHtml(bookUploadState.courseCode) + '">')
      + field('bookCourseName', 'Course name', 'For example Social Science Success',
        '<input type="text" id="bookCourseName" class="form-control" autocomplete="off" value="' + escapeHtml(bookUploadState.courseName) + '">')
      + field('bookDomainId', 'Domain', 'Normally 1. The copies for Domain 2 and 5 are made automatically.',
        '<input type="number" id="bookDomainId" class="form-control" min="1" value="' + (bookUploadState.domainId || 1) + '">')
    + '</div>'
    + '<div id="courseNomenclaturePreview" style="display:none;"></div>'
    + bookStepNav('', '<button type="button" class="btn btn-primary" onclick="step1Next();">Next <i class="fa fa-arrow-right"></i></button>'));

  $('#bookCourseCode, #bookCourseName').on('input', updateNomenclaturePreview);
  $('#bookCourseCode, #bookCourseName, #bookDomainId').on('input', function() {
    if ($.trim(this.value)) showBookFieldError(this.id, '');
  });
  updateNomenclaturePreview();
}

function updateNomenclaturePreview() {
  var code = $('#bookCourseCode').val().trim();
  var name = $('#bookCourseName').val().trim();
  var box = $('#courseNomenclaturePreview').toggle(!!(code && name));
  if (!code || !name) return;
  var isOpen = box.children('details').prop('open');
  box.html('<details' + (isOpen ? ' open' : '') + '><summary>Show the file names of this book</summary>'
    + '<dl class="book-facts mt-2">'
      + bookFactHtml('Book folder', '<code>' + escapeHtml(code + '@' + name) + '</code>')
      + bookFactHtml('PDF', '<code>' + escapeHtml(code) + '-book.pdf</code>')
      + bookFactHtml('Thumbnail', '<code>' + escapeHtml(code) + '-thumb.jpg</code>')
      + bookFactHtml('List of lessons', '<code>' + escapeHtml(code) + '-page.txt</code>')
      + bookFactHtml('Pages', '<code>' + escapeHtml(code) + '-book/</code>')
    + '</dl></details>');
}

function step1Next() {
  var code = $('#bookCourseCode').val().trim();
  var name = $('#bookCourseName').val().trim();
  var domainId = $('#bookDomainId').val().trim();
  showBookFieldError('bookCourseCode', code ? '' : 'Please type the course code.');
  showBookFieldError('bookCourseName', name ? '' : 'Please type the course name.');
  showBookFieldError('bookDomainId', domainId ? '' : 'Please type the domain. It is normally 1.');
  if (!code || !name || !domainId) {
    $('#wizardStep1Container .is-invalid').first().trigger('focus');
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
  $('#wizardStep2Container').html(
    bookStepHead(2, 'Add the folder of the book. The PDF, the lessons (page.txt), the thumbnail and the videos in it are all taken automatically. Only a PDF is fine too.')
    + '<div class="book-drop" id="pdfDropZone">'
      + '<i class="fa fa-cloud-upload" aria-hidden="true"></i>'
      + '<h6>Drag the book folder here, or choose it</h6>'
      + '<div class="book-hint">A book in two parts? Drag both folders here together, or choose one part after the other.</div>'
      + '<div id="bookPartStatus" class="alert alert-info" style="display:none;" role="status"></div>'
      // For a folder the browser asks "Upload 220 files to this site?" in a box of its own, which a page cannot change.
      // It does not ask for dragged folders or for single files.
      + '<input type="file" id="bookFolderInput" webkitdirectory multiple style="display:none;" onchange="handleBookFiles(this);">'
      + '<input type="file" id="bookPdfFileInput" accept=".pdf,.txt,.jpg,.jpeg,.png" multiple style="display:none;" onchange="handleBookFiles(this);">'
      + '<div class="book-actions">'
        + '<button type="button" class="btn btn-primary" onclick="$(\'#bookFolderInput\').click();"><i class="fa fa-folder-open"></i> Choose Book Folder</button>'
        + '<button type="button" class="btn btn-outline-primary" title="Select the PDF, page.txt and thumbnail together" '
          + 'onclick="$(\'#bookPdfFileInput\').click();"><i class="fa fa-file"></i> Choose Files</button>'
      + '</div>'
    + '</div>'
    + '<div id="pdfUploadProgress" class="book-drop" style="display:none;">'
      + '<h6>Uploading the book</h6>'
      + '<div class="progress"><div class="progress-bar progress-bar-striped progress-bar-animated" id="pdfProgressBar" style="width:0%"></div></div>'
      + '<div id="pdfUploadStatus" role="status">Starting...</div>'
      + '<div class="book-hint mt-2 mb-0">A big book takes a few minutes. Please keep this page open.</div>'
    + '</div>'
    + '<div id="pdfUploadResult" style="display:none;"></div>'
    + bookStepNav('showStep(1);', '<button type="button" class="btn btn-primary" id="step2NextBtn" onclick="goToStep3();" disabled>Next <i class="fa fa-arrow-right"></i></button>'));
  bookPartsChosen = [];

  acceptDroppedFolders(document.getElementById('pdfDropZone'), useBookFolder, useBookFiles);
}

function acceptDroppedFolders(dropZone, onFolders, onFiles) {
  function showDragging(dragging) {
    $(dropZone).toggleClass('is-dragging', dragging);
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
      showBookError('Please drag either folders or files, not both together.');
    } else if (folders.length) {
      readDroppedFolders(folders, onFolders, function() {
        showBookError('The folder could not be read. Please use the button Choose Book Folder.');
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
    showBookError('There is no PDF in the files you chose. Please select the PDF of the book too.');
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
  $('#bookPartStatus').html('<div class="mb-2"><i class="fa fa-check-circle"></i> <b>Part ' + folder.part + ' is added:</b> '
    + escapeHtml(bookFolderTitle(folder)) + '. Now add Part ' + other + '.'
    + (findInBookFolder(folder.files, /page\.txt$/i) ? '' : '<br><b>Its page.txt is missing.</b> To make one book of both parts, '
      + 'choose Part ' + folder.part + ' again with its page.txt.') + '</div>'
    + '<div class="book-actions"><button type="button" class="btn btn-sm btn-primary" onclick="$(\'#' + bookPartInput + '\').click();">'
      + '<i class="fa fa-folder-open"></i> Choose Part ' + other + '</button>'
    + '<button type="button" class="btn btn-sm btn-outline-primary" onclick="useWholeBookFolder(bookPartsChosen[0].files, true);">'
      + 'Upload Only Part ' + folder.part + '</button></div>').show();
}

// Makes one book of the folders "MSMA-I-08@..." and "MSMA-II-08@..."
function useBookParts(folders) {
  folders.sort(function(a, b) { return a.part - b.part; });
  if (!folders.every(function(folder, i) { return folder.part === i + 1; })) {
    showBookError('These folders are not Part 1 and Part 2 of one book. Their names need I and II, such as MSMA-I-08 and MSMA-II-08.');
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
    showBookError('Every part needs its PDF and its page.txt. This is missing: ' + missing.join(', ') + '.');
    return;
  }
  var others = folders.filter(function(folder) { return !isPartOfThisBook(folder.name); });
  askBookUpload((others.length ? 'You are uploading ' + bookUploadState.courseCode + ', but '
      + others.map(function(folder) { return bookFolderCode(folder.name); }).join(' and ') + ' looks like another book. ' : '')
    + 'Make one book from ' + folders.map(function(folder) { return 'Part ' + folder.part + ': ' + bookFolderTitle(folder); }).join(', ')
    + '?', 'fa-book', function() {
    uploadPdfFile(folders[0].pdf, [].concat.apply([], folders.map(function(folder) { return folder.files; })), folders);
  });
}

function useWholeBookFolder(files, accepted) {
  var pdf = findInBookFolder(files, /-book\.pdf$/i) || findInBookFolder(files, /\.pdf$/i);
  if (!pdf) {
    showBookError('There is no PDF in this folder. Please choose the folder that has the PDF and the folders L1, L2... in it.');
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
  if (videos) found.push(bookCount(videos, 'video'));
  askBookUpload(otherBookWarning(files) + 'Upload ' + found.join(', ') + '?'
    + (pageTxt ? '' : ' There is no page.txt in it, so the lessons are read from the PDF.'), 'fa-book', function() {
    uploadPdfFile(pdf, files);
  });
}

// The same number as BookUploadDraftFileService.PIECE_SIZE
var BOOK_PIECE_SIZE = 28 * 1024 * 1024;
var BOOK_FILE_TRIES = 3;

function uploadPdfFile(file, folderFiles, parts) {
  if (!file.name.toLowerCase().endsWith('.pdf')) {
    showBookError('This file is not a PDF. Please choose the PDF of the book.');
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
  $('#pdfUploadStatus').text('Sending the PDF (' + (size / (1024 * 1024)).toFixed(1) + ' MB)...');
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
        showPdfUploadError(data.message || 'Something went wrong. Please try again.');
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
    $('#pdfUploadStatus').text('The PDF is sent. Now its pages are made...');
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
        showPdfUploadError(data.message || 'Something went wrong. Please try again.');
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
          $('#pdfUploadStatus').text('Making the pages: ' + pagesDone + ' of ' + data.totalPages);
        },
        onSuccess: function(done) {
          showProcessedPdf($.extend({}, done, data), folderFiles);
        },
        onError: function(message) {
          showPdfUploadError(message);
        }
      });
    },
    error: function() {
      showPdfUploadError('The server did not answer. Please check your internet connection and try again.');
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
          options.onError(data.message || 'Something went wrong on the server. Please try again.', data);
        } else {
          // The server says when it was stopped itself, so a big book may take as long as it needs
          var sign = data.seconds !== undefined ? data.seconds : data.pagesDone;
          if (sign !== undefined && sign !== lastSign) {
            lastSign = sign;
            lastChange = Date.now();
          }
          if (Date.now() - lastChange > STUCK_AFTER_MS) {
            options.onError('The server stopped working on this book. Please try again.', data);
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
          options.onError('The server is not answering. Please check your internet connection and try again.', {});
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
    '<div class="alert alert-danger" role="alert"><div class="book-result"><i class="fa fa-times-circle"></i>'
      + '<div><b>The book was not uploaded</b>' + escapeHtml(message)
        + '<div class="mt-2"><button type="button" class="btn btn-sm btn-primary" onclick="reUploadPdf();"><i class="fa fa-refresh"></i> Try Again</button></div>'
      + '</div></div></div>'
  ).show();
}

function showProcessedPdf(data, folderFiles) {
  bookUploadState.sessionId = data.sessionId;
  bookUploadState.totalPages = data.totalPages;
  bookUploadState.pdfUploaded = true;
  bookUploadFolder = folderFiles ? {sessionId: data.sessionId, files: folderFiles, parts: data.lessons && data} : null;

  $('#pdfUploadResult').html(bookFilesHtml('Made from the first page')).show();
  $('#pdfUploadProgress').hide();
  $('#step2NextBtn').prop('disabled', false);

  renderPagePreviewStrip(data.sessionId, bookUploadState.courseCode, Math.min(data.totalPages, 10));
  saveBookUploadDraft(false);
  findLessons(folderFiles && function() {
    var videos = findVideosInFolder(folderFiles);
    if (videos.length) {
      $('#pdfUploadResult').append('<div class="alert alert-info"><i class="fa fa-video-camera"></i> <b>'
        + bookCount(videos.length, 'video') + ' found in the folder.</b> They are added to their lessons in Step 4.</div>');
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
    setFoundLessons(lessons, 'found in the page.txt of all parts');
    if (onDone) onDone(bookCount(lessons.length, 'lesson') + ' found in the page.txt of all parts. Please check them.', true);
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
    $('#pdfUploadResult').append('<div class="alert alert-warning"><i class="fa fa-exclamation-triangle"></i> '
      + escapeHtml(reason.replace(/\.$/, '')) + '. The lessons are read from the PDF instead.</div>');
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
        setFoundLessons(data.lessons, 'found in ' + pageTxt.name);
        $('#step2NextBtn').prop('disabled', false);
        if (onDone) {
          onDone(bookCount(data.lessons.length, 'lesson') + ' found in ' + pageTxt.name + '. Please check them.', true);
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
    '<div class="alert alert-info">'
      + '<i class="fa fa-list"></i> <b>' + bookCount(lessons.length, 'lesson') + ' ' + escapeHtml(source) + '.</b> '
      + 'Click Next to check them.'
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
  return '<div class="card h-100"><div class="card-body text-center">'
      + '<img id="bookThumbImg" src="' + getThumbnailUrl() + '" alt="Thumbnail of the book" class="book-cover">'
      + '<div id="bookThumbCaption" class="book-hint my-2">' + caption + '</div>'
      + '<input type="file" id="bookThumbInput" accept="image/jpeg,image/png" style="display:none;" onchange="uploadCustomThumbnail(this);">'
      + '<button type="button" id="bookThumbBtn" class="btn btn-sm btn-outline-primary" onclick="$(\'#bookThumbInput\').click();">'
        + '<i class="fa fa-picture-o"></i> Change Thumbnail</button>'
      + '<div class="book-hint mt-1">JPG or PNG</div>'
    + '</div></div>';
}

function uploadCustomThumbnail(input) {
  var file = input.files[0];
  input.value = '';
  if (!file) return;
  var fileError = thumbnailFileError(file);
  if (fileError) {
    showBookError(fileError);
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
      $('#bookThumbCaption').text('Your own thumbnail');
    } else {
      $('#bookThumbCaption').text('The thumbnail was not changed');
      showBookError(data.httpStatus === undefined && data.message || 'The thumbnail could not be uploaded. Please try again.');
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
    container.append(pagePictureHtml(i));
  }
  if (bookUploadState.totalPages > count) {
    container.append('<button type="button" class="book-more" onclick="showAllPages();">Show ' + (bookUploadState.totalPages - count) + ' more</button>');
  }
}

function previewPageFullSize(pageNum) {
  $('#pagePreviewModal').remove();
  $('body').append('<div class="modal fade book-modal" id="pagePreviewModal" tabindex="-1" role="dialog" aria-labelledby="pagePreviewTitle">'
    + '<div class="modal-dialog modal-lg"><div class="modal-content"></div></div></div>');
  showBookPageInPopup(pageNum);
  $('#pagePreviewModal').modal('show');
}

function autoDetectLessons() {
  collectAndSync();
  if (bookUploadState.lessons.length > 1) {
    askBookUpload('Find the lessons in the book again? The lessons in this table are replaced, also those you changed yourself.', 'fa-magic', autoDetectLessonsFinal);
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
      showBookDone(message);
    } else {
      showBookError(message);
    }
  });
}

function extractTocFromPdf(onDone) {
  var message = 'The lessons could not be read from the PDF. Please add them in the table.';
  var found = false;
  // Wait for the result: moving on early would keep only the default Cover row
  $('#step2NextBtn').prop('disabled', true);
  $('#tocDetecting').remove();
  $('#pdfUploadResult').append(
    '<div class="alert alert-info" id="tocDetecting" role="status"><i class="fa fa-spinner fa-spin"></i> Looking for the lessons in the PDF...</div>'
  );
  var sessionId = bookUploadState.sessionId;

  function finish() {
    $('#tocDetecting').remove();
    $('#step2NextBtn').prop('disabled', false);
    if (onDone) {
      onDone(message, found);
    }
  }

  function showNotFound(moreHtml) {
    $('#pdfUploadResult').append('<div class="alert alert-warning"><i class="fa fa-exclamation-triangle"></i> ' + escapeHtml(message) + moreHtml + '</div>');
  }

  function showResult(data) {
    bookUploadState.firstPageLabel = data.firstPageLabel;
    message = data.message || message;
    if ((data.status === 'Success' || data.status === 'SUCCESS') && data.lessons && data.lessons.length > 0) {
      setFoundLessons(data.lessons, 'found in the PDF');
      found = true;
      message = bookCount(data.lessons.length, 'lesson') + ' found in the PDF. Please check them.';
    } else if (data.status === 'Success' || data.status === 'SUCCESS') {
      message = 'The PDF has a contents page, but no lessons could be read from it. Please add them in the next step.';
      showNotFound(data.tocTextPreview ? '<details class="mt-1"><summary>Show the text of the contents page</summary>'
        + '<pre style="max-height:300px;overflow:auto;">' + escapeHtml(data.tocTextPreview) + '</pre></details>' : '');
    } else {
      showNotFound('');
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
    error: function() {
      showNotFound('');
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

  $('#wizardStep3Container').html(
    bookStepHead(3, 'Check the names and the pages of the lessons. The book has ' + bookCount(bookUploadState.totalPages, 'page')
      + '. Progress and Grading must both be on in a lesson with videos, or students will not see its videos.')
    + '<div class="book-head">'
      + '<div class="book-actions">'
        + '<button type="button" class="btn btn-sm btn-outline-primary" onclick="addLessonRow();"><i class="fa fa-plus"></i> Add Lesson</button>'
        + '<button type="button" class="btn btn-sm btn-outline-primary" onclick="addHeaderRow();"><i class="fa fa-bookmark"></i> Add Heading</button>'
        + '<button type="button" class="btn btn-sm btn-outline-primary" onclick="addTestRow();"><i class="fa fa-pencil-square"></i> Add Test Paper</button>'
      + '</div>'
      + '<button type="button" class="btn btn-sm btn-outline-primary" onclick="autoDetectLessons();"><i class="fa fa-magic"></i> Find Lessons Automatically</button>'
    + '</div>'
    + '<div class="book-table">'
      + '<table id="lessonsTable">'
        + '<thead><tr>'
          + '<th style="width:36px;">#</th>'
          + '<th style="width:110px;">Folder</th>'
          + '<th style="min-width:220px;">Lesson name</th>'
          + '<th style="width:84px;">First page</th>'
          + '<th style="width:84px;">Last page</th>'
          + '<th style="width:70px;">Progress</th>'
          + '<th style="width:70px;">Grading</th>'
          + '<th style="width:74px;" title="Days to finish the lesson">Days</th>'
          + '<th style="width:160px;">Type</th>'
          + '<th style="width:74px;" title="Number of the lesson in the book">Number</th>'
          + '<th style="width:132px;">Move or remove</th>'
        + '</tr></thead>'
        + '<tbody id="lessonsTableBody"></tbody>'
      + '</table>'
    + '</div>'
    + '<div id="lessonPagePreview" class="mt-3" style="display:none;"></div>'
    + '<div id="lessonsError" class="alert alert-danger mt-3 mb-0" role="alert" style="display:none;"></div>'
    + bookStepNav('showStep(2);', '<button type="button" class="btn btn-primary" onclick="step3Next();">Next <i class="fa fa-arrow-right"></i></button>'));
  renderLessonRows();

  $('#lessonsTableBody').on('change input', '.lesson-field, .lesson-check', function() {
    if ($.trim(this.value)) $(this).removeClass('is-invalid');
    if (!$('#lessonsTableBody .is-invalid').length) $('#lessonsError').hide();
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
  var row = 'Row ' + (index + 1) + ', ';
  var input = function(field, label, type, extra) {
    return '<input type="' + type + '" class="form-control form-control-sm lesson-field" data-field="' + field + '" aria-label="' + row + label
      + '" value="' + escapeHtml(String(lesson[field] === undefined || lesson[field] === null ? '' : lesson[field])) + '"' + (extra || '') + '>';
  };
  var check = function(field, label) {
    return '<input type="checkbox" class="lesson-check" data-field="' + field + '" aria-label="' + row + label + '"' + (lesson[field] === 'Y' ? ' checked' : '') + '>';
  };
  var button = function(call, icon, label, color) {
    return '<button type="button" class="btn btn-sm btn-icon btn-' + color + '" onclick="' + call + '" title="' + label + '" aria-label="' + row + label + '">'
      + '<i class="fa ' + icon + '"></i></button>';
  };
  var showPages = ' onfocus="showPagePreviewForLesson(' + index + ');"';

  return '<tr data-index="' + index + '" class="' + (lesson.lessonType === 'H' ? 'is-heading' : lesson.lessonType === 'T' ? 'is-test' : '') + '">'
    + '<td class="text-center">' + (index + 1) + '</td>'
    + '<td>' + input('folderName', 'folder', 'text') + '</td>'
    + '<td>' + input('lessonName', 'lesson name', 'text') + '</td>'
    + '<td>' + input('startPage', 'first page', 'text', showPages) + '</td>'
    + '<td>' + input('endPage', 'last page', 'text', showPages) + '</td>'
    + '<td class="text-center">' + check('eligibleProgress', 'progress') + '</td>'
    + '<td class="text-center">' + check('eligibleGrading', 'grading') + '</td>'
    + '<td>' + input('completionDays', 'days', 'number', ' min="0"') + '</td>'
    + '<td><select class="form-control form-control-sm lesson-field" data-field="lessonType" aria-label="' + row + 'type">'
      + LESSON_TYPES.map(function(type) {
        return '<option value="' + type.code + '"' + (type.code === lesson.lessonType ? ' selected' : '') + '>' + escapeHtml(type.label) + '</option>';
      }).join('') + '</select></td>'
    + '<td>' + input('serialNumber', 'number', 'number', ' min="0"') + '</td>'
    + '<td><div class="book-actions">'
      + button('moveLessonRow(' + index + ',-1);', 'fa-arrow-up', 'Move up', 'secondary')
      + button('moveLessonRow(' + index + ',1);', 'fa-arrow-down', 'Move down', 'secondary')
      + button('removeLessonRow(' + index + ');', 'fa-trash', 'Remove', 'outline-danger')
    + '</div></td>'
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
  $('#lessonsTableBody [data-field="lessonName"]').last().trigger('focus');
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
  $('#lessonsTableBody [data-field="lessonName"]').last().trigger('focus');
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
    + '<h6>Pages ' + escapeHtml(lesson.startPage) + ' to ' + escapeHtml(lesson.endPage) + ': ' + escapeHtml(lesson.lessonName || lesson.folderName) + '</h6>'
    + '<div class="book-pages">';
  var maxPreview = Math.min(endNum - startNum + 1, 8);
  for (var p = startNum; p < startNum + maxPreview; p++) {
    html += pagePictureHtml(p);
  }
  if ((endNum - startNum + 1) > maxPreview) {
    html += '<div class="book-more">and ' + ((endNum - startNum + 1) - maxPreview) + ' more</div>';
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
    showLessonsError('Please add at least one lesson.');
    return;
  }
  var empty = $('#lessonsTableBody [data-field="folderName"], #lessonsTableBody [data-field="lessonName"]').filter(function() {
    return !$.trim(this.value);
  });
  $('#lessonsTableBody .is-invalid').removeClass('is-invalid');
  if (empty.length) {
    var rows = empty.map(function() { return Number($(this).closest('tr').attr('data-index')) + 1; }).get();
    rows = rows.filter(function(row, i) { return rows.indexOf(row) === i; });
    empty.addClass('is-invalid');
    showLessonsError('The folder or the lesson name is empty in row ' + rows.join(', ') + '.');
    empty.first().trigger('focus');
    return;
  }

  $('#lessonsError').hide();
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
        showLessonsError(data.message || 'The lessons could not be saved. Please try again.');
      }
    },
    error: function() {
      customLoader(false);
      showLessonsError('The lessons could not be saved. Please check your internet connection and click Next again.');
    }
  });
}

// ===================== STEP 4: LESSON VIDEOS =====================

function buildStep4() {
  $('#wizardStep4Container').html(
    bookStepHead(4, 'Add the videos of the lessons, or click Next to go on without videos. You can also add them after the upload, with Edit.')
    + '<div class="book-drop" id="videoDropZone">'
      + '<i class="fa fa-cloud-upload" aria-hidden="true"></i>'
      + '<h6>Drag the book folder here, or choose it</h6>'
      + '<div class="book-hint">Each video goes to its lesson by the name of its folder (L1, L5, TP1...). Videos without a folder need the lesson '
        + 'at the start of their name, such as L5-ESCS-03-V2-1.mp4.</div>'
      + '<input type="file" id="bookVideoFolderInput" webkitdirectory multiple style="display:none;" onchange="handleBookVideoFolder(this);">'
      + '<input type="file" id="bookVideosInput" accept="video/*" multiple style="display:none;" onchange="handleBookVideoFolder(this);">'
      + '<div class="book-actions">'
        + '<button type="button" class="btn btn-primary" onclick="$(\'#bookVideoFolderInput\').click();"><i class="fa fa-folder-open"></i> Choose Book Folder</button>'
        + '<button type="button" class="btn btn-outline-primary" onclick="$(\'#bookVideosInput\').click();"><i class="fa fa-video-camera"></i> Choose Videos</button>'
      + '</div>'
    + '</div>'
    + '<div id="bookVideoSummary" class="mt-3" aria-live="polite"></div>'
    + '<h6 class="mt-3 mb-2">Videos of each lesson</h6>'
    + '<div id="lessonVideoList"></div>'
    + bookStepNav('leaveVideoStep(backToStep3);', '<button type="button" class="btn btn-primary" onclick="leaveVideoStep(goToStep5);">Next <i class="fa fa-arrow-right"></i></button>'));
  acceptDroppedFolders(document.getElementById('videoDropZone'), useBookVideos, useBookVideos);

  var videoListHtml = '';
  for (var i = 0; i < bookUploadState.lessons.length; i++) {
    var lesson = bookUploadState.lessons[i];
    if (lesson.lessonType === 'H') continue;

    videoListHtml +=
      '<div class="card book-lesson">'
        + '<button type="button" class="btn book-lesson-head" id="videoHead' + i + '" aria-expanded="false" aria-controls="videoSection' + i
          + '" onclick="showVideoSection(' + i + ', !$(\'#videoSection' + i + '\').is(\':visible\'));">'
          + '<i class="fa ' + getLessonTypeIcon(lesson.lessonType) + '" aria-hidden="true"></i>'
          + '<span><b>' + escapeHtml(lesson.folderName) + '</b> ' + escapeHtml(lesson.lessonName) + '</span>'
          + '<span class="badge badge-secondary" id="videoCount' + i + '">No videos</span>'
          + '<i class="fa fa-chevron-down" aria-hidden="true"></i>'
        + '</button>'
        + '<div id="videoSection' + i + '" class="card-body" style="display:none;">'
          + '<div id="videoList' + i + '"></div>'
          + '<input type="file" id="videoInput' + i + '" accept="video/*" multiple style="display:none;" '
            + 'onchange="handleVideoUpload(' + i + ', this.files);">'
          + '<button type="button" class="btn btn-sm btn-outline-primary" onclick="$(\'#videoInput' + i + '\').click();">'
            + '<i class="fa fa-plus"></i> Add Videos</button>'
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
    showBookError('Please wait, the videos are still being uploaded.');
    return;
  }
  // The failed videos are only listed here, so on another step they would be forgotten
  var failed = $('#lessonVideoList .video-failed');
  if (failed.length) {
    showBookError((failed.length === 1 ? '1 video was' : failed.length + ' videos were')
      + ' not uploaded. Please click Retry or remove ' + (failed.length === 1 ? 'it' : 'them') + ' before you go on.');
    failed.closest('.card-body').each(function() { showVideoSection(this.id.replace('videoSection', ''), true); });
    failed[0].scrollIntoView({behavior: 'smooth', block: 'center'});
    return;
  }
  // It would go on playing on the next step
  closeLessonVideo();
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
    showBookError('Please wait, the videos are still being uploaded.');
    return;
  }
  var warning = otherBookWarning(files);
  if (!warning) {
    addVideosFromFolder(files);
    return;
  }
  askBookUpload(warning + 'Use them all the same?', 'fa-video-camera', function() {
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
      + (haveVideos.length === 1 ? ' has' : ' have') + ' videos already. Add the new ones too?', 'fa-video-camera', function() {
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
    html = '<div class="alert alert-warning">There are no videos (MP4, WEBM or MOV) in what you chose.</div>';
  } else {
    html = '<div class="alert alert-info"><b>' + (matched || !alreadyDone
        ? bookCount(matched, 'video') + ' for ' + bookCount(lessonIndexes.length, 'lesson') + '.' : 'No new videos.') + '</b>'
      + (alreadyDone ? ' ' + alreadyDone + (alreadyDone === 1 ? ' was' : ' were') + ' uploaded before.' : '')
      + ' <span id="bookVideoProgress"></span></div>';
    if (notMatched.length) {
      html += '<div class="alert alert-warning"><b>' + bookCount(notMatched.length, 'video') + ' left out,</b> because there is no lesson with this folder name: '
        + escapeHtml(notMatched.join(', ')) + '. You can add ' + (notMatched.length === 1 ? 'it' : 'them') + ' to a lesson below.</div>';
    }
  }
  $('#bookVideoSummary').html(html);
  lessonIndexes.forEach(function(i) {
    showVideoSection(i, true);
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
    $('#videoList' + lessonIndex).append(videoRowHtml(itemId, file.name + ' (' + bookFileSize(file) + ')', 'Waiting...'));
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
    $('#bookVideoProgress').html(bookCount(bookVideosSent, 'video') + ' uploaded.'
      + (failed ? ' <b class="text-danger">' + bookCount(failed, 'video') + ' failed.</b> '
        + '<button type="button" class="btn btn-sm btn-primary" onclick="retryFailedVideos();">'
          + '<i class="fa fa-refresh"></i> Retry Failed Videos</button>' : ''));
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
      '<span class="text-danger"><i class="fa fa-exclamation-circle"></i> ' + escapeHtml(message) + '</span>'
      + '<button type="button" class="btn btn-sm btn-primary" onclick="retryVideo(\'' + item.itemId + '\');">'
        + '<i class="fa fa-refresh"></i> Retry</button>'
      + '<button type="button" class="btn btn-sm btn-icon btn-outline-danger" title="Remove" aria-label="Remove" onclick="removeFailedVideo(\'' + item.itemId + '\');">'
        + '<i class="fa fa-trash"></i></button>');
  }

  function finish(data) {
    if (isBookFileSaved(data)) {
      storedName = data.storedFileName || file.name;
      row.find('span:first').text(storedName + ' (' + bookFileSize(file) + ')');
      row.children('span').last().html(savedVideoHtml(item.lessonIndex, storedName, item.itemId));
    } else {
      showFailed(data.message || 'Not uploaded');
    }
    updateVideoCount(item.lessonIndex);
    onDone(storedName);
  }

  sendVideoFile(item, function(text) { row.children('span').last().text(text); }, finish);
}

// Sends the file of the item. A second call with the same item goes on where the first one stopped.
function sendVideoFile(item, onStatus, onAnswer) {
  var file = item.file;
  var fields = {
    sessionId: item.sessionId,
    courseCode: item.courseCode,
    courseName: item.courseName,
    lessonFolder: item.folderName,
    videoNumber: item.number
  };

  function sendBigVideo() {
    var isRetry = item.sentPieces.count > 0;
    sendInPieces(file, function(sent) {
      onStatus('Uploading ' + Math.floor(sent * 100 / file.size) + '%');
    }, function(data) {
      if (!isBookFileSaved(data)) {
        onAnswer(data);
        return;
      }
      onStatus('Saving...');
      sendBookFile('finish-video', $.extend({uploadId: data.uploadId, size: file.size, fileName: file.name}, fields), function(answer) {
        if (answer.sendAgain) {
          // The server does not have the pieces any more
          item.sentPieces = {};
          if (isRetry) {
            sendBigVideo();
            return;
          }
        }
        onAnswer(answer);
      });
    }, item.sentPieces);
  }

  if (file.size > BOOK_PIECE_SIZE) {
    sendBigVideo();
  } else {
    sendBookFile('upload-video', $.extend({file: file}, fields), onAnswer);
  }
}

function isBookFileSaved(data) {
  // The LMS writes "success"
  return String(data.status).toUpperCase() === 'SUCCESS';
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
      onAnswer({httpStatus: xhr.status, message: xhr.status === 413 ? 'The file is too big for the server'
        : xhr.status ? 'The server had a problem' : 'No connection to the server'});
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
  askBookUpload('Remove the video ' + fileName + ' from ' + lesson.folderName + '?', 'fa-trash', function() {
    var failed = function(message) {
      showBookError(message || 'The video could not be removed. Please try again.');
    };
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
        } else {
          failed(data.message);
        }
      },
      error: function() { failed(); }
    });
  });
}

function getBookVideoUrl(lessonFolder, fileName) {
  return getBookUploadApiUrl('video') + '?' + $.param({
    sessionId: bookUploadState.sessionId, courseCode: bookUploadState.courseCode,
    courseName: bookUploadState.courseName, lessonFolder: lessonFolder, fileName: fileName
  });
}

function playVideoButtonHtml(lessonIndex, fileName) {
  return '<button type="button" class="btn btn-sm btn-outline-primary play-video" data-file="' + escapeHtml(fileName)
    + '" onclick="toggleLessonVideo(this, ' + lessonIndex + ');"><i class="fa fa-play"></i> Play</button>';
}

function closeLessonVideo() {
  $('#lessonVideoList .video-player').remove();
  $('#lessonVideoList .play-video').html('<i class="fa fa-play"></i> Play');
}

// Opens the player in the row of the video, or closes it. Only one is open at a time.
function toggleLessonVideo(button, lessonIndex) {
  var row = $(button).closest('[id^="video_"]');
  var isOpen = row.children('.video-player').length > 0;
  closeLessonVideo();
  if (isOpen) return;

  $(button).html('<i class="fa fa-times"></i> Close');
  var player = $('<div class="video-player"><video controls autoplay></video></div>');
  player.children('video').on('error', function() {
    player.html('<span class="text-danger">This video cannot be played. Please check the file, or upload it again as MP4.</span>');
  }).attr('src', getBookVideoUrl(bookUploadState.lessons[lessonIndex].folderName, $(button).attr('data-file')));
  row.append(player);
}

function updateVideoCount(lessonIndex) {
  var count = $('#videoList' + lessonIndex).children().not('.video-failed').length;
  $('#videoCount' + lessonIndex).text(count ? bookCount(count, 'video') : 'No videos')
    .toggleClass('badge-success', count > 0).toggleClass('badge-secondary', count === 0);
}

// ===================== STEP 5: PREVIEW & UPLOAD =====================

function goToStep5() {
  buildStep5();
  showStep(5);
}

function buildStep5() {
  bookUploadState.uploadDone = false;
  $('#wizardStep5Container').html(
    bookStepHead(5, 'Check the book. Preview Book shows the pages and videos as students will see them.')
    + '<div id="previewContent">' + bookListNote('Loading the book...') + '</div>'
    + bookStepNav('showStep(4);', '<div class="book-actions">'
      + '<button type="button" class="btn btn-outline-primary" id="previewBookBtn" disabled><i class="fa fa-eye"></i> Preview Book</button>'
      + '<button type="button" class="btn btn-success" id="confirmUploadBtn" onclick="confirmUpload();" disabled>'
        + '<i class="fa fa-cloud-upload"></i> Upload to LMS</button></div>'));

  function failed(message) {
    $('#previewContent').html('<div class="alert alert-danger" role="alert"><b>The book could not be loaded.</b> ' + escapeHtml(message || 'Please try again.')
      + '<div class="mt-2"><button type="button" class="btn btn-sm btn-primary" onclick="buildStep5();"><i class="fa fa-refresh"></i> Try Again</button></div></div>');
  }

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
        $('#previewBookBtn').prop('disabled', false).on('click', function() { openBookPreview(data); });
        $('#confirmUploadBtn').prop('disabled', false);
        resumeLmsUpload();
      } else {
        failed(data.message);
      }
    },
    error: function() { failed(); }
  });
}

function renderPreviewContent(data) {
  var lessons = data.lessons || [];
  var isThere = function(there) {
    return there ? '<span class="text-success"><i class="fa fa-check-circle"></i> Ready</span>'
      : '<span class="text-danger"><i class="fa fa-times-circle"></i> Missing</span>';
  };
  var yesNo = function(value) {
    return value === 'Y' ? '<i class="fa fa-check text-success" aria-hidden="true"></i><span class="sr-only">Yes</span>' : 'No';
  };
  var videoCount = lessons.reduce(function(sum, lesson) { return sum + (lesson.resources || []).length; }, 0);

  $('#previewContent').html(
    '<div class="row mb-3">'
      + '<div class="col-md-3 text-center mb-3"><img src="' + getThumbnailUrl() + '" alt="Thumbnail of the book" class="book-cover"></div>'
      + '<div class="col-md-9"><dl class="book-facts">'
        + bookFactHtml('Course code', escapeHtml(data.courseCode))
        + bookFactHtml('Course name', escapeHtml(data.courseName))
        + bookFactHtml('PDF', isThere(data.hasBookPdf))
        + bookFactHtml('Thumbnail', isThere(data.hasThumb))
        + bookFactHtml('List of lessons', isThere(data.hasPageTxt))
        + bookFactHtml('Pages', escapeHtml(String(data.pageCount)))
        + bookFactHtml('Lessons', String(lessons.length))
        + bookFactHtml('Videos', videoCount ? String(videoCount) : 'None')
      + '</dl></div>'
    + '</div>'
    + (lessons.length ? '<h6 class="mb-2">Lessons</h6><div class="book-table"><table>'
      + '<thead><tr><th>#</th><th>Folder</th><th>Lesson name</th><th>Pages</th><th>Type</th><th>Progress</th><th>Grading</th><th>Days</th><th>Videos</th></tr></thead><tbody>'
      + lessons.map(function(lesson, i) {
        return '<tr class="' + (lesson.lessonType === 'H' ? 'is-heading' : lesson.lessonType === 'T' ? 'is-test' : '') + '">'
          + '<td>' + (i + 1) + '</td>'
          + '<td>' + escapeHtml(lesson.folderName) + '</td>'
          + '<td>' + escapeHtml(lesson.lessonName) + '</td>'
          + '<td style="white-space:nowrap;">' + (lesson.startPage ? escapeHtml(lesson.startPage) + ' to ' + escapeHtml(lesson.endPage) : '') + '</td>'
          + '<td>' + escapeHtml(getLessonTypeLabel(lesson.lessonType)) + '</td>'
          + '<td>' + yesNo(lesson.eligibleProgress) + '</td>'
          + '<td>' + yesNo(lesson.eligibleGrading) + '</td>'
          + '<td>' + escapeHtml(String(lesson.completionDays)) + '</td>'
          + '<td>' + ((lesson.resources || []).map(escapeHtml).join('<br>') || 'None') + '</td>'
        + '</tr>';
      }).join('') + '</tbody></table></div>' : '')
    + '<div class="book-option"><input type="checkbox" id="optResourceUpload" checked>'
      + '<div><label for="optResourceUpload">Upload the files too (pages, videos and thumbnail)</label>'
        + '<div class="book-hint">Keep this on. Turn it off only when the files of this book are on the server already.</div></div></div>');
}

function renderDomainCopyProgress(data) {
  if (!data.domainCopyProgress || !data.domainCopyProgress.length) {
    return '';
  }
  // The names of the steps come from the server and are saved with the older uploads too
  var places = {DOMAIN_1_UPLOAD: 'Domain 1', DOMAIN_2_COPY: 'Domain 2 (copy)', DOMAIN_5_COPY: 'Domain 5 (copy)'};
  var states = {
    SUCCESS: {label: 'Done', color: 'success'},
    FAILED: {label: 'Failed', color: 'danger'},
    SKIPPED: {label: 'Not started', color: 'secondary'}
  };
  return '<h6 class="mb-2">Where the book is</h6><div class="list-group" id="domainCopyProgressList">'
    + data.domainCopyProgress.map(function(step) {
      var state = states[step.status] || {label: 'Waiting', color: 'secondary'};
      return '<div class="list-group-item"><div class="book-row"><div class="book-row-text">'
          + '<b>' + escapeHtml(places[step.step] || step.label || step.step) + '</b>'
          + (step.courseId ? ' <span class="book-hint">Course ID ' + escapeHtml(String(step.courseId)) + '</span>' : '')
          + (step.message && step.status !== 'SUCCESS' ? '<div>' + escapeHtml(step.message) + '</div>' : '')
        + '</div><span class="badge badge-' + state.color + '">' + state.label + '</span></div></div>';
    }).join('') + '</div>';
}

// The server knows what is done already, so this goes on where the upload failed
function showRetryUploadButton() {
  $('#confirmUploadBtn').prop('disabled', false).attr('onclick', 'confirmUploadFinal();')
    .html('<i class="fa fa-refresh"></i> Try Again');
}

function handleUploadResponse(data) {
  $('#lmsUploadProgress, #previewContent > .upload-error').remove();
  bookUploadState.uploadDone = String(data.status).toUpperCase() === 'SUCCESS';
  updateWizardStepsBar();
  var isFullSuccess = data.status === 'Success' || data.status === 'SUCCESS';
  var isPartial = data.status === 'PARTIAL_SUCCESS';
  scrollToBookPage();

  if (isFullSuccess || isPartial) {
    $('#previewContent').html(
      (isFullSuccess
        ? bookResultHtml('success', 'fa-check-circle', 'The book is uploaded', 'It is in Domain 1, 2 and 5. To change its videos, lessons or thumbnail, use Edit in the list of uploaded books.')
        : bookResultHtml('warning', 'fa-exclamation-triangle', 'The book is not in every domain yet', 'It is in Domain 1, but a copy failed. Click Try Again: only what is missing is done.'))
      + renderDomainCopyProgress(data)
    );

    if (isFullSuccess) {
      $('#previewBookBtn, #wizardStep5Container .book-back').remove();
      $('#confirmUploadBtn').prop('disabled', false).removeClass('btn-success').addClass('btn-primary').attr('onclick', 'startNewBookUpload();')
        .html('<i class="fa fa-plus"></i> Upload Another Book');
    } else {
      showRetryUploadButton();
    }
    loadBookUploadDraftsList();
    loadBookUploadResultsList();
    return;
  }

  var steps = data.failedStep
    ? lmsUploadStepsHtml(data.failedStep, 'fa-times-circle', '')
      + '<div class="mt-2">Try Again goes on from the step that failed. Files that were sent already are not sent again.</div>'
    : '';
  var mustBeCorrected = data.status === 'VALIDATION_FAILED';
  $('#previewContent').prepend($(bookResultHtml(mustBeCorrected ? 'warning' : 'danger', mustBeCorrected ? 'fa-exclamation-triangle' : 'fa-times-circle',
    mustBeCorrected ? 'Something in the book must be corrected first' : 'The book was not uploaded',
    String(data.message || 'Please try again.').replace(/^Validation failed: /, ''), steps)).addClass('upload-error'));
  showRetryUploadButton();
  loadBookUploadResultsList();
}

function confirmUpload() {
  askBookUpload('Upload ' + bookUploadState.courseCode + ' (' + bookUploadState.courseName + ') to the LMS now? '
    + 'You can still change its videos, lessons and thumbnail later.', 'fa-cloud-upload', confirmUploadFinal);
}

function confirmUploadFinal() {
  // The option is not on the page any more when only the copies are left
  var resourceOption = $('#optResourceUpload');
  startLmsUpload({
    sessionId: bookUploadState.sessionId || '',
    courseCode: bookUploadState.courseCode,
    courseName: bookUploadState.courseName,
    domainid: bookUploadState.domainId,
    resourceUpload: !resourceOption.length || resourceOption.is(':checked')
  });
}

// In the order of the server, which tells the key of the step it is at
var LMS_UPLOAD_STEPS = [
  {key: 'FILES', label: 'Preparing the book files'},
  {key: 'CHECK', label: 'Checking the book'},
  {key: 'LESSONS', label: 'Saving the course, lessons and videos'},
  {key: 'PAGES', label: 'Uploading the pages'},
  {key: 'COPY', label: 'Copying the book to Domain 2 and 5'}
];

// The server answers at once and uploads in the background. Starting a course that is being uploaded
// already does not upload it twice: the server answers with the upload that is running.
function startLmsUpload(request) {
  $('#confirmUploadBtn').prop('disabled', true).html('<i class="fa fa-spinner fa-spin"></i> Uploading...');
  $.ajax({
    url: getBookUploadApiUrl('confirm-upload'),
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
      } else if (data.failedStep && data.status !== 'PARTIAL_SUCCESS' && data.sessionId === bookUploadState.sessionId) {
        handleUploadResponse(data);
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
  scrollToBookPage();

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
        message: 'The server is not answering. The upload may still be running, so please look at the list of uploaded books in a few minutes before you try again.'
      });
    }
  });
}

function lmsUploadStepIndex(key) {
  return Math.max(0, LMS_UPLOAD_STEPS.map(function(step) { return step.key; }).indexOf(key));
}

function lmsUploadStepsHtml(currentKey, currentIcon, currentCount) {
  var current = lmsUploadStepIndex(currentKey);
  return '<ul class="book-jobs">' + LMS_UPLOAD_STEPS.map(function(step, index) {
    var icon = index < current ? 'fa-check-circle' : index === current ? currentIcon : 'fa-circle-o';
    return '<li' + (index === current ? ' class="font-weight-bold"' : '') + '><i class="fa ' + icon + '" aria-hidden="true"></i> ' + step.label
      + (index === current ? currentCount : '') + '</li>';
  }).join('') + '</ul>';
}

function renderLmsUploadProgress(box, data) {
  var seconds = data.seconds || 0;
  var count = data.total ? ': ' + data.done + ' of ' + data.total + ' files' : '';
  box.html('<div class="book-row">'
      + '<b>Uploading to the LMS: step ' + (lmsUploadStepIndex(data.step) + 1) + ' of ' + LMS_UPLOAD_STEPS.length + '</b>'
      + '<span>' + bookTime(seconds) + '</span></div>'
    + lmsUploadStepsHtml(data.step, 'fa-spinner fa-spin', count)
    + '<div class="mt-2">You can close this page, the upload goes on. The result is then in the list of uploaded books.</div>');
}

// The book as students will see it: pages, lessons and videos. Everything comes from the draft,
// unless data brings its own pageUrl(label) and videoUrl(lesson, fileName).
function openBookPreview(data) {
  var labels = data.pageLabels || [];
  var lessons = data.lessons || [];
  var total = labels.length || bookUploadState.totalPages;
  // "i-07" and "I-7" are the same page
  var sameName = function(label) { return String(label).trim().toLowerCase().replace(/(^|\D)0+(?=\d)/g, '$1'); };
  var names = labels.map(sameName);
  var firstPages = lessons.map(function(lesson) { return names.indexOf(sameName(lesson.startPage)) + 1; });
  var page = 1;
  var lessonShown = -1;

  function warningsOf(lesson, index) {
    var warnings = [];
    var hasVideos = (lesson.resources || []).length > 0;
    if (labels.length && lesson.startPage && !firstPages[index]) warnings.push('Page ' + lesson.startPage + ' is not in the book');
    if (lesson.lessonType === 'L' && !hasVideos) warnings.push('This lesson has no video');
    if (hasVideos && (lesson.eligibleProgress !== 'Y' || lesson.eligibleGrading !== 'Y')) {
      warnings.push('Students will not see the videos: Progress and Grading must both be on');
    }
    return warnings;
  }

  var warningCount = 0;
  var list = lessons.map(function(lesson, index) {
    var warnings = warningsOf(lesson, index);
    var videos = (lesson.resources || []).length;
    warningCount += warnings.length;
    return '<button type="button" class="list-group-item list-group-item-action py-2 text-left" data-lesson="' + index + '">'
      + '<b>' + escapeHtml(lesson.lessonName) + '</b><br/>'
      + '<small>' + (lesson.startPage ? 'Pages ' + escapeHtml(lesson.startPage) + ' to ' + escapeHtml(lesson.endPage) : 'Heading')
        + (videos ? ', ' + bookCount(videos, 'video') : '') + '</small>'
      + warnings.map(function(warning) {
        return '<small class="d-block text-danger"><i class="fa fa-exclamation-triangle"></i> ' + escapeHtml(warning) + '</small>';
      }).join('')
    + '</button>';
  }).join('');

  $('#bookPreviewModal').remove();
  var modal = $(
    '<div class="modal fade book-modal" id="bookPreviewModal" tabindex="-1" role="dialog" aria-labelledby="bookPreviewTitle">'
      + '<div class="modal-dialog modal-lg" style="max-width:1100px;width:95%;"><div class="modal-content">'
        + '<div class="modal-header"><h5 id="bookPreviewTitle">Preview: ' + escapeHtml(data.courseName) + '</h5>'
          + '<button type="button" class="close" data-dismiss="modal" aria-label="Close">&times;</button></div>'
        + '<div class="modal-body">'
          + (warningCount ? '<div class="alert alert-warning"><b>' + bookCount(warningCount, 'thing')
            + ' to check,</b> marked in red in the list of lessons.</div>' : '')
          + '<div class="row">'
            + '<div class="col-md-4 mb-3"><div class="list-group" style="max-height:70vh;overflow-y:auto;">' + list + '</div></div>'
            + '<div class="col-md-8">'
              + '<div class="d-flex flex-wrap justify-content-center align-items-center mb-2">'
                + '<button type="button" class="btn btn-sm btn-secondary" id="bookPreviewPrev"><i class="fa fa-arrow-left"></i> Previous</button>'
                + '<label class="mx-2 mb-0" for="bookPreviewPage">Page</label>'
                + '<select id="bookPreviewPage" class="form-control" style="width:auto;"></select>'
                + '<span class="mx-2">of ' + total + '</span>'
                + '<button type="button" class="btn btn-sm btn-secondary" id="bookPreviewNext">Next <i class="fa fa-arrow-right"></i></button>'
              + '</div>'
              + '<div class="text-center mb-2"><button type="button" class="btn btn-sm btn-outline-primary" id="bookPreviewToVideos"></button></div>'
              + '<div class="text-center" style="min-height:300px;"><img id="bookPreviewImage" alt="" style="max-width:100%;border:1px solid #dde2ec;"></div>'
              + '<div id="bookPreviewVideos" class="mt-3"></div>'
            + '</div>'
          + '</div>'
        + '</div>'
      + '</div></div>'
    + '</div>'
  );
  $('body').append(modal);
  for (var i = 1; i <= total; i++) {
    $('#bookPreviewPage').append($('<option>').val(i).text(i + (labels[i - 1] && sameName(labels[i - 1]) !== String(i) ? ' (' + labels[i - 1] + ')' : '')));
  }

  function lessonOf(number) {
    var found = -1;
    firstPages.forEach(function(first, index) {
      if (first && first <= number && (found < 0 || first > firstPages[found])) found = index;
    });
    return found;
  }

  function showLesson(index) {
    if (index === lessonShown) return;
    lessonShown = index;
    var button = modal.find('[data-lesson]').removeClass('active').filter('[data-lesson="' + index + '"]').addClass('active');
    button.find('small').removeClass('text-danger');
    modal.find('[data-lesson]').not(button).find('small.d-block').addClass('text-danger');
    var lesson = lessons[index] || {};
    var videos = lesson.resources || [];
    $('#bookPreviewToVideos').toggle(videos.length > 0).html('<i class="fa fa-arrow-down"></i> ' + bookCount(videos.length, 'video') + ' below the page');
    $('#bookPreviewVideos').html(videos.length ? '<h6 class="mb-2">Videos of ' + escapeHtml(lesson.lessonName) + '</h6><div class="row">'
      + videos.map(function(fileName) {
        var url = data.videoUrl ? data.videoUrl(lesson, fileName) : getBookVideoUrl(lesson.folderName, fileName);
        return '<div class="col-sm-6 mb-3"><video controls preload="none" src="' + escapeHtml(url) + '"></video>'
          + '<div class="book-hint">' + escapeHtml(fileName) + '</div></div>';
      }).join('') + '</div>' : '');
  }

  function showPage(number, lessonIndex) {
    page = Math.min(Math.max(number, 1), total);
    $('#bookPreviewImage').attr({src: data.pageUrl ? data.pageUrl(labels[page - 1]) : getPageImageUrl(page), alt: 'Page ' + (labels[page - 1] || page)});
    $('#bookPreviewPage').val(page);
    $('#bookPreviewPrev').prop('disabled', page <= 1);
    $('#bookPreviewNext').prop('disabled', page >= total);
    showLesson(lessonIndex === undefined ? lessonOf(page) : lessonIndex);
  }

  $('#bookPreviewToVideos').on('click', function() { $('#bookPreviewVideos')[0].scrollIntoView({behavior: 'smooth'}); });
  $('#bookPreviewPrev').on('click', function() { showPage(page - 1); });
  $('#bookPreviewNext').on('click', function() { showPage(page + 1); });
  $('#bookPreviewPage').on('change', function() { showPage(Number(this.value)); });
  modal.find('[data-lesson]').on('click', function() {
    var index = Number($(this).attr('data-lesson'));
    showPage(firstPages[index] || page, index);
  });
  // Also stops a video that is playing
  modal.on('hidden.bs.modal', function() { modal.remove(); });
  showPage(1);
  modal.modal('show');
}

function showAllPages() {
  var container = $('#pagePreviewStrip');
  container.empty();
  renderPagePreviewStrip(bookUploadState.sessionId, bookUploadState.courseCode, bookUploadState.totalPages);
}
