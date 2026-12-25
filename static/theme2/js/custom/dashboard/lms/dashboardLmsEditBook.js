// Changes a book that is in the LMS already. It is opened from the Upload Books page and uses its helpers
// (dashboardLmsUploadBook.js). Nothing reaches the students before "Update Book" is confirmed.

// The book that is open, or null:
// {sessionId, code, title, version, book: as it is in the LMS, thumbnail: is there a new one,
//  lessons: [{externalid, folder, lessonName, ..., before: as it is in the LMS,
//             items: [{name} or {upload}], uploaded: [names], fileNames: {name: name on the computer}, lastNumber}]}
var bookEdit = null;
var bookEditBooks = null;
var bookEditSaveTimer = null;
var bookEditSending = 0;
var bookEditUploadCount = 0;

var BOOK_EDIT_FIELDS = [
  {key: 'lessonName', label: 'name'},
  {key: 'lessonType', label: 'type'},
  {key: 'start', label: 'first page'},
  {key: 'end', label: 'last page'},
  {key: 'eligibleForProgress', label: 'progress'},
  {key: 'eligibleForGrading', label: 'grading'},
  {key: 'completionDays', label: 'days'}
];

function callBookEdit(type, action, data, onAnswer) {
  $.ajax({
    url: getBookUploadApiUrl('edit/' + action),
    type: type,
    global: false,
    cache: false,
    timeout: 60000,
    contentType: APPLICATION_JSON_VALUE,
    data: type === 'POST' ? JSON.stringify(data) : data,
    success: onAnswer,
    error: function() {
      onAnswer({status: 'FAILED', noAnswer: true, message: 'The server did not answer. Please check your internet connection and try again.'});
    }
  });
}

// ===================== FIND A BOOK =====================

function getBookEditSearchHtml() {
  return '<div class="book-block"><div class="book-head"><div><h6><label class="mb-0" for="bookEditSearch">Edit any other book in the LMS</label></h6>'
      + '<div class="book-hint">Change the videos, lessons or thumbnail of a book. The change is made in all its copies too.</div></div></div>'
    + '<div class="d-flex" style="max-width:700px;gap:8px;">'
      + '<input type="text" class="form-control" id="bookEditSearch" list="bookEditBooks" autocomplete="off"'
        + ' placeholder="Type the course code or name" onfocus="loadBookEditBooks();"'
        + ' oninput="showBookFieldError(\'bookEditSearch\', \'\');" onkeydown="if (event.key === \'Enter\') openSearchedBook();">'
      + '<datalist id="bookEditBooks"></datalist>'
      + '<button type="button" class="btn btn-primary" onclick="openSearchedBook();" style="white-space:nowrap;"><i class="fa fa-pencil"></i> Edit</button>'
    + '</div><div class="book-error" id="bookEditSearchError" role="alert"></div></div>';
}

function loadBookEditBooks(onDone) {
  if (bookEditBooks) {
    if ($('#bookEditBooks').children().length === 0) showBookEditBooks();
    if (onDone) onDone();
    return;
  }
  callBookEdit('GET', 'books', {}, function(data) {
    if (!isBookFileSaved(data)) {
      showBookError(data.message || 'The list of books could not be loaded. Please try again.');
      return;
    }
    bookEditBooks = data.books || [];
    showBookEditBooks();
    if (onDone) onDone();
  });
}

function showBookEditBooks() {
  $('#bookEditBooks').html(bookEditBooks.map(function(book) {
    return '<option value="' + escapeHtml(book.externalid) + '">' + escapeHtml(book.title) + '</option>';
  }).join(''));
}

function openSearchedBook() {
  var text = $.trim($('#bookEditSearch').val()).toLowerCase();
  if (!text) {
    showBookFieldError('bookEditSearch', 'Please type a course code or name.');
    return;
  }
  loadBookEditBooks(function() {
    var exact = bookEditBooks.filter(function(book) {
      return book.externalid.toLowerCase() === text || book.title.toLowerCase() === text;
    });
    var found = exact.length ? exact : bookEditBooks.filter(function(book) {
      return (book.externalid + ' ' + book.title).toLowerCase().indexOf(text) >= 0;
    });
    if (found.length === 1) {
      openBookEdit(found[0].externalid);
    } else {
      showBookFieldError('bookEditSearch', found.length ? found.length + ' books match. Please type the full course code or choose it from the list.'
        : 'No book has this code or name.');
    }
  });
}

// ===================== OPEN AND CLOSE =====================

function openBookEdit(courseCode) {
  customLoader(true);
  callBookEdit('GET', 'book', {courseCode: courseCode}, function(data) {
    customLoader(false);
    if (!isBookFileSaved(data)) {
      showBookError(data.message || 'The book could not be opened. Please try again.');
      return;
    }
    var draft = data.draft;
    var dropped = applyBookEditDraft(data.book, draft);
    $('#bookUploadHome').hide();
    renderBookEdit(data.history || []);
    $('#bookEditSection').show()[0].scrollIntoView({block: 'start'});
    if (draft) {
      $('#bookEditStatus').html(bookEditNote('alert-info', 'These are the changes that ' + (draft.updatedByUserName || 'someone')
        + ' made on ' + formatBookUploadDraftDate(draft.updatedAt) + '. They are not in the LMS yet. Click Update Book to send them.'));
    }
    if (dropped.length) {
      $('#bookEditStatus').append(bookEditNote('alert-warning', 'The book was changed in the LMS meanwhile, so please repeat your changes in: '
        + dropped.join(', ')));
    }
    var job = data.job || {};
    if (job.status === 'PROCESSING') {
      followBookUpdate(job);
    } else if (draft && job.sessionId === draft.sessionId && job.status === 'FAILED') {
      showBookUpdateFailed(job.message);
    }
  });
}

// Puts the saved changes on top of the book. Returns the lessons that somebody else changed meanwhile.
function applyBookEditDraft(book, draft) {
  var edit = draft && draft.edit || {lessons: []};
  var dropped = [];
  bookEdit = {
    sessionId: draft ? draft.sessionId : 'edit-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    code: book.externalid,
    title: book.title,
    version: book.version,
    book: book,
    thumbnail: !!edit.thumbnail,
    lessons: book.lessons.map(function(before) {
      before.videos = before.videos || [];
      before.removedVideos = before.removedVideos || [];
      var saved = edit.lessons.filter(function(lesson) { return lesson.externalid === before.externalid; })[0];
      var lesson = $.extend({}, before, {before: before, uploaded: [], fileNames: {}, lastNumber: 0});
      var videos = before.videos;
      if (saved) {
        // Never use a number twice: the file on S3 would be overwritten
        lesson.lastNumber = saved.lastNumber || 0;
        lesson.uploaded = saved.uploaded || [];
        lesson.fileNames = saved.fileNames || {};
        if (saved.before === bookEditLessonKey(before)) {
          $.extend(lesson, saved.values);
          videos = saved.videos;
        } else if (saved.after !== bookEditLessonKey(before)) {
          dropped.push(before.folder);
        }
      }
      lesson.items = videos.map(function(name) { return {name: name}; });
      return lesson;
    })
  };
  return dropped;
}

function bookEditLessonKey(lesson) {
  return JSON.stringify(bookEditValues(lesson).concat([lesson.before ? bookEditVideos(lesson) : lesson.videos]));
}

function bookEditValues(lesson) {
  return BOOK_EDIT_FIELDS.map(function(field) {
    var value = lesson[field.key];
    return value === null || value === undefined ? '' : $.trim(String(value));
  });
}

function bookEditVideos(lesson) {
  return lesson.items.filter(function(item) { return item.name; }).map(function(item) { return item.name; });
}

function bookEditUploads() {
  var uploads = [];
  (bookEdit ? bookEdit.lessons : []).forEach(function(lesson) {
    lesson.items.forEach(function(item) { if (item.upload) uploads.push(item.upload); });
  });
  return uploads;
}

function isBookEditBusy() {
  if (bookEditUploads().some(function(upload) { return !upload.failed; })) {
    showBookError('Please wait, the videos are still being uploaded.');
    return true;
  }
  return false;
}

function closeBookEdit() {
  if (isBookEditBusy()) return;
  var close = function() {
    bookEdit = null;
    $('#bookEditSection').hide().empty();
    $('#bookUploadHome').show();
    loadBookUploadDraftsList();
    loadBookUploadResultsList();
  };
  if (bookEditSaveTimer) {
    saveBookEdit(close);
  } else {
    close();
  }
}

function discardBookEdit() {
  if (isBookEditBusy()) return;
  askBookUpload('Discard all your changes to this book? What is in the LMS already stays as it is.', 'fa-undo', function() {
    clearTimeout(bookEditSaveTimer);
    bookEditSaveTimer = null;
    var code = bookEdit.code;
    $.ajax({
      url: getBookUploadApiUrl('delete-draft'),
      type: 'POST',
      contentType: APPLICATION_JSON_VALUE,
      data: JSON.stringify({sessionId: bookEdit.sessionId, deleteTempFiles: true}),
      // It is not found when nothing was changed yet, which is fine
      success: function() { openBookEdit(code); },
      error: function() { showBookError('The changes could not be discarded. Please try again.'); }
    });
  });
}

// ===================== SAVE THE CHANGES THAT ARE NOT IN THE LMS YET =====================

function bookEditChanged() {
  showBookEditSummary();
  clearTimeout(bookEditSaveTimer);
  bookEditSaveTimer = setTimeout(function() { saveBookEdit(); }, 1000);
}

function saveBookEdit(onDone) {
  clearTimeout(bookEditSaveTimer);
  bookEditSaveTimer = null;
  var edit = bookEdit;
  $('#bookEditSaved').text('Saving your changes...');
  callBookEdit('POST', 'save-draft', {
    sessionId: edit.sessionId,
    courseCode: edit.code,
    courseName: edit.title,
    edit: {
      thumbnail: edit.thumbnail,
      lessons: edit.lessons.filter(function(lesson) {
        return lesson.lastNumber || bookEditLessonKey(lesson) !== bookEditLessonKey(lesson.before);
      }).map(function(lesson) {
        var values = {};
        BOOK_EDIT_FIELDS.forEach(function(field) { values[field.key] = lesson[field.key]; });
        return {
          externalid: lesson.externalid, values: values, videos: bookEditVideos(lesson), uploaded: lesson.uploaded,
          fileNames: lesson.fileNames, lastNumber: lesson.lastNumber, before: bookEditLessonKey(lesson.before), after: bookEditLessonKey(lesson)
        };
      })
    }
  }, function(data) {
    if (bookEdit !== edit) return;
    if (isBookFileSaved(data)) {
      $('#bookEditSaved').text('Your changes are saved here, but students do not see them before you click Update Book.');
      if (onDone) onDone();
      return;
    }
    $('#bookEditSaved').text('Your changes are not saved yet.');
    showBookError(data.message || 'Your changes could not be saved. Please try again.');
  });
}

// ===================== THE PAGE =====================

// An old book can have copies that do not belong to it any more. They are not changed.
function bookEditNotLinkedHtml() {
  var notThere = [1, 2, 5].filter(function(domain) { return bookEdit.book.domains.map(Number).indexOf(domain) < 0; });
  return notThere.length ? bookEditNote('alert-warning', 'This book has no linked copy in Domain ' + notThere.join(' and ')
    + ', so your changes will not be seen there. Please tell the developers before you update it.') : '';
}

function bookEditNote(type, text) {
  return '<div class="alert ' + type + '" role="status">' + escapeHtml(text) + '</div>';
}

function bookEditPlaces() {
  var classes = bookEdit.book.classes || 0;
  return 'Domain ' + bookEdit.book.domains.join(', ') + (classes ? ' and ' + classes + (classes === 1 ? ' class' : ' classes') : '');
}

function renderBookEdit(history) {
  $('#bookEditSection').html(
    '<div class="book-head">'
      + '<div><h5>Edit ' + escapeHtml(bookEdit.code) + '</h5>'
        + '<div class="book-hint">' + escapeHtml(bookEdit.title) + '. Every change is made in ' + escapeHtml(bookEditPlaces()) + '.</div></div>'
      + '<button type="button" class="btn btn-secondary" onclick="closeBookEdit();"><i class="fa fa-th-list"></i> All Books</button>'
    + '</div>'
    + bookEditNotLinkedHtml()
    + '<div id="bookEditStatus"></div>'
    + '<div id="bookEditBody">'
      + '<div class="card book-block"><div class="card-body d-flex align-items-center flex-wrap" style="gap:16px;" id="bookEditThumbnail"></div></div>'
      + '<div class="book-block">'
        + '<div class="book-head"><div><h6>Lessons</h6><div class="book-hint">Click a lesson to change it or its videos</div></div></div>'
        + '<div id="bookEditLessons">'
          + bookEdit.lessons.map(function(lesson, index) {
            return '<div class="card book-lesson" id="bookEditLesson' + index + '">'
              + '<button type="button" class="btn book-lesson-head" aria-expanded="false" aria-controls="bookEditLessonBody' + index + '"'
                + ' onclick="toggleBookEditLesson(' + index + ');"></button>'
              + '<div class="card-body" id="bookEditLessonBody' + index + '" style="display:none;"></div></div>';
          }).join('')
        + '</div>'
      + '</div>'
      + '<div class="card book-block"><div class="card-body">'
        + '<h6 class="mb-2">Your changes</h6><div id="bookEditSummary"></div>'
        + '<div class="book-hint" id="bookEditSaved" role="status"></div>'
        + '<div class="text-danger" id="bookEditMistakes" role="alert"></div>'
        + '<div class="book-nav mt-3">'
          + '<button type="button" class="btn btn-outline-danger" id="bookEditDiscard" onclick="discardBookEdit();"><i class="fa fa-undo"></i> Discard Changes</button>'
          + '<div class="book-actions"><button type="button" class="btn btn-outline-primary" onclick="previewBookEdit();"><i class="fa fa-eye"></i> Preview Book</button>'
          + '<button type="button" class="btn btn-success" id="bookEditUpdate" onclick="confirmBookUpdate();"><i class="fa fa-cloud-upload"></i> Update Book</button></div>'
        + '</div>'
      + '</div></div>'
    + '</div>'
    + '<div class="book-head"><div><h6>Earlier changes</h6><div class="book-hint">Who changed this book, and when</div></div></div>' + bookEditHistoryHtml(history)
  );
  bookEdit.lessons.forEach(function(lesson, index) { showBookEditLessonTitle(index); });
  showBookEditThumbnail();
  showBookEditSummary();
}

function bookEditHistoryHtml(history) {
  if (!history.length) return bookListNote('This book was not edited yet.');
  return '<div class="list-group">' + history.map(function(entry) {
    return '<div class="list-group-item"><b>' + escapeHtml(entry.changedBy) + '</b>'
      + '<div class="book-hint">' + escapeHtml(formatBookUploadDraftDate(entry.changedAt))
      + (entry.changedIn ? ' · ' + escapeHtml(entry.changedIn) : '') + '</div>'
      + '<div class="book-changes">' + entry.changes.map(function(change) { return '<div>' + escapeHtml(change) + '</div>'; }).join('') + '</div></div>';
  }).join('') + '</div>';
}

function showBookEditLessonTitle(index) {
  var lesson = bookEdit.lessons[index];
  var count = bookEditVideos(lesson).length;
  var changed = bookEditLessonKey(lesson) !== bookEditLessonKey(lesson.before);
  $('#bookEditLesson' + index).children('button').html(
    '<i class="fa ' + getLessonTypeIcon(lesson.lessonType) + '" aria-hidden="true"></i><span><b>' + escapeHtml(lesson.folder) + '</b> '
    + escapeHtml(lesson.lessonName) + ' <span class="book-hint">Pages ' + escapeHtml(lesson.start) + ' to ' + escapeHtml(lesson.end) + '</span></span>'
    + (changed ? '<span class="badge badge-warning">Changed</span>' : '')
    + '<span class="badge badge-' + (count ? 'success' : 'secondary') + '">' + (count ? bookCount(count, 'video') : 'No videos') + '</span>'
    + '<i class="fa fa-chevron-down" aria-hidden="true"></i>');
}

function toggleBookEditLesson(index) {
  var body = $('#bookEditLessonBody' + index);
  var open = !body.is(':visible');
  closeBookEditVideo();
  if (open && !body.children().length) renderBookEditLesson(index);
  body.toggle(open);
  $('#bookEditLesson' + index).children('button').attr('aria-expanded', String(open));
}

function renderBookEditLesson(index) {
  var lesson = bookEdit.lessons[index];
  var field = function(key, label, size, input) {
    return '<div class="form-group ' + size + '"><label for="bookEdit_' + key + index + '">' + label + '</label>' + input + '</div>';
  };
  var attributes = function(key) {
    return ' id="bookEdit_' + key + index + '" data-field="' + key + '" class="form-control"';
  };
  var text = function(key, extra) {
    return '<input type="text"' + attributes(key) + (extra || '') + ' value="' + escapeHtml(String(lesson[key] || '')) + '">';
  };
  var types = LESSON_TYPES.some(function(type) { return type.code === lesson.lessonType; }) ? LESSON_TYPES
    : LESSON_TYPES.concat([{code: lesson.lessonType || '', label: lesson.lessonType || 'Not set'}]);
  var yesNo = function(key, label) {
    return '<div class="form-check mr-4"><input type="checkbox" class="form-check-input" id="bookEdit_' + key + index + '" data-field="' + key + '"'
      + (lesson[key] === 'Y' ? ' checked' : '') + '><label class="form-check-label" for="bookEdit_' + key + index + '">' + label + '</label></div>';
  };
  var body = $('#bookEditLessonBody' + index).html(
    '<div class="form-row">'
      + field('lessonName', 'Lesson name', 'col-md-5', text('lessonName', ' maxlength="256"'))
      + field('lessonType', 'Type', 'col-md-3', '<select' + attributes('lessonType') + '>' + types.map(function(type) {
        return '<option value="' + escapeHtml(type.code) + '"' + (type.code === lesson.lessonType ? ' selected' : '') + '>' + escapeHtml(type.label) + '</option>';
      }).join('') + '</select>')
      + field('start', 'First page', 'col-4 col-md-1', text('start', ' maxlength="10"'))
      + field('end', 'Last page', 'col-4 col-md-1', text('end', ' maxlength="10"'))
      + field('completionDays', 'Days', 'col-4 col-md-2', '<input type="number" min="0"' + attributes('completionDays')
        + ' value="' + (lesson.completionDays === null || lesson.completionDays === undefined ? '' : lesson.completionDays) + '">')
    + '</div>'
    + '<div class="d-flex mb-1">' + yesNo('eligibleForProgress', 'Progress') + yesNo('eligibleForGrading', 'Grading') + '</div>'
    + '<div data-hidden-videos></div>'
    + '<div data-videos></div>'
    + '<input type="file" accept="video/*" multiple style="display:none;" data-add>'
    + '<button type="button" class="btn btn-sm btn-outline-primary" data-add-button><i class="fa fa-plus"></i> Add Videos</button>'
  );
  body.find('[data-field]').on('input change', function() {
    var key = $(this).attr('data-field');
    var value = this.type === 'checkbox' ? (this.checked ? 'Y' : 'N') : this.value;
    // An empty number means: leave it as it is
    lesson[key] = key === 'completionDays' ? (value === '' ? lesson.before[key] : Number(value)) : value;
    showBookEditLessonTitle(index);
    showHiddenVideosNote(index);
    bookEditChanged();
  });
  body.find('[data-add-button]').on('click', function() { body.find('[data-add]').trigger('click'); });
  body.find('[data-add]').on('change', function() {
    addBookEditVideos(lesson, sortVideosByName(Array.prototype.slice.call(this.files)));
    this.value = '';
  });
  renderBookEditVideos(index);
}

function showHiddenVideosNote(index) {
  var lesson = bookEdit.lessons[index];
  var hidden = lesson.items.length && (lesson.eligibleForProgress !== 'Y' || lesson.eligibleForGrading !== 'Y');
  $('#bookEditLessonBody' + index).children('[data-hidden-videos]').html(hidden
    ? bookEditNote('alert-warning', 'Students do not see the videos of this lesson. Progress and Grading must both be on.') : '');
}

// ===================== VIDEOS =====================

// Those of the LMS and those that were uploaded here, but are not in the lesson
function removedBookEditVideos(lesson) {
  var videos = bookEditVideos(lesson);
  return lesson.before.videos.concat(lesson.before.removedVideos, lesson.uploaded).filter(function(name, i, all) {
    return videos.indexOf(name) < 0 && all.indexOf(name) === i;
  });
}

function renderBookEditVideos(index) {
  var lesson = bookEdit.lessons[index];
  var box = $('#bookEditLessonBody' + index).children('[data-videos]');
  if (!box.length) return;
  var button = function(action, icon, label, color, text) {
    return '<button type="button" class="btn btn-sm btn-' + color + (text ? '' : ' btn-icon') + '" data-action="' + action + '" title="' + label + '" aria-label="' + label + '">'
      + '<i class="fa ' + icon + '"></i>' + (text ? ' ' + label : '') + '</button>';
  };
  var row = function(attribute, content) {
    return '<div class="book-video" ' + attribute + '>' + content + '</div>';
  };
  // The new name says nothing to the person who chose the file
  var title = function(name) {
    return escapeHtml(name) + (lesson.fileNames[name] ? ' <span class="book-hint">(' + escapeHtml(lesson.fileNames[name]) + ')</span>' : '');
  };
  var last = lesson.items.length - 1;
  var removed = removedBookEditVideos(lesson);
  box.html('<div class="mb-2"><b>Videos</b> <span class="book-hint">' + (lesson.items.length ? 'Students see them in this order' : 'This lesson has no videos') + '</span></div>'
    + lesson.items.map(function(item, i) {
      var move = '<span class="book-actions">' + button('up', 'fa-arrow-up', 'Move up', 'secondary') + button('down', 'fa-arrow-down', 'Move down', 'secondary') + '</span>';
      if (item.upload) {
        var upload = item.upload;
        return row('data-item="' + i + '" id="' + upload.id + '"', move + '<span class="book-video-name">' + escapeHtml(upload.file.name)
          + (upload.replaces ? ' <span class="book-hint">instead of ' + escapeHtml(upload.replaces) + '</span>' : '') + '</span>'
          + '<span data-text class="' + (upload.failed ? 'text-danger' : 'book-hint') + '">' + escapeHtml(upload.text) + '</span>'
          + (upload.failed ? button('retry', 'fa-refresh', 'Retry', 'primary', true) + button('remove', 'fa-trash', 'Remove', 'outline-danger', true) : ''));
      }
      return row('data-item="' + i + '"', move + '<span class="book-video-name">' + title(item.name)
        + (lesson.uploaded.indexOf(item.name) >= 0 && lesson.before.videos.indexOf(item.name) < 0 ? ' <span class="badge badge-success">New</span>' : '') + '</span>'
        + button('play', 'fa-play', 'Play', 'outline-primary', true) + button('replace', 'fa-exchange', 'Replace', 'outline-primary', true)
        + button('remove', 'fa-trash', 'Remove', 'outline-danger', true));
    }).join('')
    + (removed.length ? '<div class="mt-3 mb-2"><b>Removed videos</b> <span class="book-hint">Students do not see these. The files are kept.</span></div>'
      + removed.map(function(name, i) {
        return row('data-removed="' + i + '"', '<span class="book-video-name book-hint">' + title(name) + '</span>'
          + button('play', 'fa-play', 'Play', 'outline-primary', true) + button('putBack', 'fa-undo', 'Put back', 'outline-primary', true));
      }).join('') : ''));
  box.children('[data-item="0"]').find('[data-action="up"]').prop('disabled', true);
  box.children('[data-item="' + last + '"]').find('[data-action="down"]').prop('disabled', true);

  box.find('[data-action]').on('click', function() {
    var place = $(this).closest('[data-item],[data-removed]');
    var i = Number(place.attr('data-item'));
    var item = lesson.items[i];
    var name = item ? item.name : removed[Number(place.attr('data-removed'))];
    var action = $(this).attr('data-action');
    if (action === 'play') {
      toggleBookEditVideo($(this), lesson, name);
    } else if (action === 'replace') {
      chooseBookEditReplacement(lesson, name);
    } else if (action === 'retry') {
      item.upload.failed = false;
      item.upload.text = 'Waiting...';
      renderBookEditVideos(index);
      sendBookEditVideos();
    } else {
      if (action === 'putBack') {
        lesson.items.push({name: name});
      } else {
        lesson.items.splice(i, 1);
        if (action !== 'remove') lesson.items.splice(action === 'up' ? i - 1 : i + 1, 0, item);
      }
      bookEditVideosChanged(lesson);
    }
  });
  showHiddenVideosNote(index);
}

function bookEditVideosChanged(lesson) {
  var index = bookEdit.lessons.indexOf(lesson);
  renderBookEditVideos(index);
  showBookEditLessonTitle(index);
  bookEditChanged();
}

function chooseBookEditReplacement(lesson, name) {
  $('<input type="file" accept="video/*">').on('change', function() {
    if (this.files[0]) addBookEditVideos(lesson, [this.files[0]], name);
  }).trigger('click');
}

// With replaces, the old video stays until the new one has arrived
function addBookEditVideos(lesson, files, replaces) {
  if (!files.length) return;
  var place = lesson.items.length;
  lesson.items.forEach(function(item, i) { if (replaces && item.name === replaces) place = i; });
  files.forEach(function(file, i) {
    lesson.items.splice(place + i, 0, {upload: {
      id: 'bookEditUpload' + (++bookEditUploadCount), edit: bookEdit, lesson: lesson, file: file, replaces: replaces, text: 'Waiting...',
      sessionId: bookEdit.sessionId, courseCode: bookEdit.code, courseName: bookEdit.title, folderName: lesson.folder,
      number: ++lesson.lastNumber, sentPieces: {}
    }});
  });
  bookEditVideosChanged(lesson);
  // The number is kept before the file is sent, so that it is never given to another file
  saveBookEdit(sendBookEditVideos);
}

function sendBookEditVideos() {
  bookEditUploads().forEach(function(upload) {
    if (upload.failed || upload.sending || bookEditSending >= BOOK_VIDEOS_AT_ONCE) return;
    bookEditSending++;
    upload.sending = true;
    var show = function(text) {
      upload.text = text;
      $('#' + upload.id).children('[data-text]').text(text);
    };
    show('Uploading...');
    sendVideoFile(upload, show, function(data) {
      bookEditSending--;
      upload.sending = false;
      // Another page or book was opened meanwhile
      if (bookEdit !== upload.edit) return;
      var lesson = upload.lesson;
      if (isBookFileSaved(data) && data.storedFileName) {
        lesson.uploaded.push(data.storedFileName);
        lesson.fileNames[data.storedFileName] = upload.file.name;
        lesson.items = lesson.items.filter(function(item) { return !upload.replaces || item.name !== upload.replaces; })
          .map(function(item) { return item.upload === upload ? {name: data.storedFileName} : item; });
      } else {
        upload.failed = true;
        upload.text = data.message || 'Not uploaded';
      }
      bookEditVideosChanged(lesson);
      sendBookEditVideos();
    });
  });
}

function getBookEditVideoUrl(lesson, name) {
  if (lesson.uploaded.indexOf(name) >= 0 && lesson.before.videos.concat(lesson.before.removedVideos).indexOf(name) < 0) {
    return getBookUploadApiUrl('video') + '?' + $.param({
      sessionId: bookEdit.sessionId, courseCode: bookEdit.code, courseName: bookEdit.title, lessonFolder: lesson.folder, fileName: name
    });
  }
  return getBookEditFileUrl(name);
}

function getBookEditFileUrl(name) {
  return bookEdit.book.filesUrl.replace(/\/*$/, '/') + encodeURIComponent(name);
}

function closeBookEditVideo() {
  $('#bookEditSection .video-player').remove();
  $('#bookEditSection [data-action="play"]').html('<i class="fa fa-play"></i> Play');
}

// Only one is open at a time
function toggleBookEditVideo(button, lesson, name) {
  var row = button.closest('[data-item],[data-removed]');
  var isOpen = row.children('.video-player').length > 0;
  closeBookEditVideo();
  if (isOpen) return;
  button.html('<i class="fa fa-times"></i> Close');
  var player = $('<div class="video-player"><video controls autoplay></video></div>');
  player.children('video').on('error', function() {
    player.html('<span class="text-danger">This video cannot be played.</span>');
  }).attr('src', getBookEditVideoUrl(lesson, name));
  row.append(player);
}

// ===================== THUMBNAIL =====================

function showBookEditThumbnail() {
  // The time stops the browser from showing the old picture
  var url = bookEdit.thumbnail ? getBookUploadApiUrl('thumbnail') + '?' + $.param({
    sessionId: bookEdit.sessionId, courseCode: bookEdit.code, courseName: bookEdit.title, v: Date.now()
  }) : getBookEditFileUrl(bookEdit.book.thumbnail) + '?v=' + Date.now();
  $('#bookEditThumbnail').html(
    '<img src="' + escapeHtml(url) + '" alt="Thumbnail of the book" class="book-cover" style="max-width:120px;max-height:150px;">'
    + '<div><h6 class="mb-2">Thumbnail' + (bookEdit.thumbnail ? ' <span class="badge badge-warning">Changed</span>' : '') + '</h6>'
      + '<input type="file" id="bookEditThumbInput" accept="image/jpeg,image/png" style="display:none;" onchange="uploadBookEditThumbnail(this);">'
      + '<div class="book-actions"><button type="button" class="btn btn-sm btn-outline-primary" id="bookEditThumbButton" onclick="$(\'#bookEditThumbInput\').click();">'
        + '<i class="fa fa-picture-o"></i> Change Thumbnail</button>'
      + (bookEdit.thumbnail ? '<button type="button" class="btn btn-sm btn-outline-danger" onclick="setBookEditThumbnail(false);">'
        + '<i class="fa fa-undo"></i> Keep the Old One</button>' : '')
      + '</div><div class="book-hint mt-1">JPG or PNG</div></div>');
}

function setBookEditThumbnail(isNew) {
  bookEdit.thumbnail = isNew;
  showBookEditThumbnail();
  bookEditChanged();
}

function uploadBookEditThumbnail(input) {
  var file = input.files[0];
  input.value = '';
  if (!file) return;
  var error = thumbnailFileError(file);
  if (error) {
    showBookError(error);
    return;
  }
  var edit = bookEdit;
  $('#bookEditThumbButton').prop('disabled', true).text('Uploading...');
  $('#bookEditUpdate').prop('disabled', true);
  // The changes are kept first, so that the picture belongs to something when the page is closed now
  saveBookEdit(function() {
    postThumbnail('upload-thumbnail', file, {sessionId: edit.sessionId, courseCode: edit.code, courseName: edit.title}, function(data) {
      if (bookEdit !== edit) return;
      showBookEditSummary();
      if (isBookFileSaved(data)) {
        setBookEditThumbnail(true);
      } else {
        showBookEditThumbnail();
        showBookError(data.httpStatus === undefined && data.message || 'The thumbnail could not be uploaded. Please try again.');
      }
    });
  });
}

// ===================== PREVIEW =====================

function bookEditLastPage(lessons) {
  return lessons.length ? $.trim(lessons[lessons.length - 1].end) : '';
}

// The name of the picture depends on the last page, like on the page of the students
function getBookEditPageUrl(label, lastPage) {
  return generateBookUrl(bookEdit.code + '-book.pdf', label, lastPage || bookEditLastPage(bookEdit.lessons));
}

// All pages, named and ordered like on the page of the students
function bookEditPageLabels() {
  var column = function(key) { return bookEdit.lessons.map(function(lesson) { return $.trim(lesson[key]); }); };
  return buildPageSequence(column('start'), column('end'), 1, bookEditLastPage(bookEdit.lessons));
}

function previewBookEdit() {
  closeBookEditVideo();
  openBookPreview({
    courseName: bookEdit.title,
    pageLabels: bookEditPageLabels(),
    lessons: bookEdit.lessons.map(function(lesson) {
      return {
        lesson: lesson, lessonName: lesson.lessonName, lessonType: lesson.lessonType, startPage: lesson.start, endPage: lesson.end,
        eligibleProgress: lesson.eligibleForProgress, eligibleGrading: lesson.eligibleForGrading, resources: bookEditVideos(lesson)
      };
    }),
    pageUrl: function(label) { return getBookEditPageUrl(label); },
    videoUrl: function(shown, name) { return getBookEditVideoUrl(shown.lesson, name); }
  });
}

// ===================== UPDATE =====================

function bookEditChanges() {
  var changes = [];
  bookEdit.lessons.forEach(function(lesson) {
    var before = bookEditValues(lesson.before);
    bookEditValues(lesson).forEach(function(value, i) {
      if (value !== before[i]) {
        var shown = BOOK_EDIT_FIELDS[i].key === 'lessonType' ? getLessonTypeLabel : String;
        changes.push(lesson.folder + ': ' + BOOK_EDIT_FIELDS[i].label + ' "' + shown(before[i]) + '" changed to "' + shown(value) + '"');
      }
    });
    var videos = bookEditVideos(lesson);
    var old = lesson.before.videos;
    var added = videos.filter(function(name) { return old.indexOf(name) < 0; });
    var removed = old.filter(function(name) { return videos.indexOf(name) < 0; });
    added.forEach(function(name) { changes.push(lesson.folder + ': video ' + name + (lesson.fileNames[name] ? ' (' + lesson.fileNames[name] + ')' : '') + ' added'); });
    removed.forEach(function(name) { changes.push(lesson.folder + ': video ' + name + ' removed'); });
    var stayed = function(name) { return added.indexOf(name) < 0 && removed.indexOf(name) < 0; };
    if (videos.filter(stayed).join('\n') !== old.filter(stayed).join('\n')) {
      changes.push(lesson.folder + ': order of the videos changed');
    }
  });
  if (bookEdit.thumbnail) changes.push('New thumbnail');
  return changes;
}

function bookEditChangesHtml(changes) {
  return '<ul class="book-changes">' + changes.map(function(change) { return '<li>' + escapeHtml(change) + '</li>'; }).join('') + '</ul>';
}

function showBookEditSummary() {
  showBookEditMistakes([]);
  var changes = bookEditChanges();
  $('#bookEditSummary').html(changes.length ? bookEditChangesHtml(changes) : '<div class="book-hint">Nothing is changed yet.</div>');
  $('#bookEditUpdate, #bookEditDiscard').prop('disabled', !changes.length);
}

function bookEditMistakes() {
  var mistakes = [];
  bookEdit.lessons.forEach(function(lesson) {
    var before = bookEditValues(lesson.before);
    var now = bookEditValues(lesson);
    var name = now[0];
    if (name !== before[0] && !name) mistakes.push(lesson.folder + ': please type a name');
    if (name !== before[0] && /[#~@]/.test(name)) mistakes.push(lesson.folder + ': the name must not have the characters # ~ @');
    if ((now[2] !== before[2] && !now[2]) || (now[3] !== before[3] && !now[3])) mistakes.push(lesson.folder + ': please type the first and the last page');
    if (now[6] !== before[6] && !/^\d{1,5}$/.test(now[6])) mistakes.push(lesson.folder + ': the days must be a whole number');
  });
  return mistakes;
}

// A page number that has no picture would give the students an empty page
function findMissingBookPages(onDone) {
  var pages = {};
  bookEdit.lessons.forEach(function(lesson) {
    ['start', 'end'].forEach(function(key) {
      if ($.trim(lesson[key]) !== $.trim(lesson.before[key])) pages[$.trim(lesson[key])] = true;
    });
  });
  // With 100 instead of 99 pages, every picture is looked for under another name
  var first = $.trim(bookEdit.lessons[0].start);
  if (getBookEditPageUrl(first) !== getBookEditPageUrl(first, bookEdit.book.lastPage)) pages[first] = true;

  var missing = [];
  var left = Object.keys(pages).length;
  if (!left) {
    onDone(missing);
    return;
  }
  var labels = bookEditPageLabels();
  Object.keys(pages).forEach(function(page) {
    // "04" is the page 4
    var label = labels.filter(function(known) { return getPageKey(known) === getPageKey(page); })[0] || page;
    var image = new Image();
    var done = function(found) {
      if (!found) missing.push(page);
      if (--left === 0) onDone(missing);
    };
    image.onload = function() { done(true); };
    image.onerror = function() { done(false); };
    image.src = getBookEditPageUrl(label);
  });
}

// The message popup of the dashboard closes too soon for a list
function showBookEditMistakes(mistakes) {
  $('#bookEditMistakes').html(mistakes.map(function(mistake) { return '<div>' + escapeHtml(mistake) + '</div>'; }).join(''));
}

function confirmBookUpdate() {
  if (isBookEditBusy()) return;
  var mistakes = bookEditMistakes();
  if (bookEditUploads().length) mistakes.push('Some videos were not uploaded. Please click Retry or remove them.');
  showBookEditMistakes(mistakes);
  if (mistakes.length) return;
  var edit = bookEdit;
  var button = $('#bookEditUpdate').prop('disabled', true);
  findMissingBookPages(function(missing) {
    if (bookEdit !== edit) return;
    button.prop('disabled', false);
    if (missing.length) {
      showBookEditMistakes(['This book has no page ' + missing.join(', ') + '. Please check the first and last pages of the lessons.']);
      return;
    }
    showBookUpdateSummary();
  });
}

function showBookUpdateSummary() {
  closeBookEditVideo();
  $('#bookUpdateModal').remove();
  var modal = $('<div class="modal fade book-modal" id="bookUpdateModal" tabindex="-1" role="dialog" aria-labelledby="bookUpdateTitle">'
    + '<div class="modal-dialog"><div class="modal-content">'
      + '<div class="modal-header"><h5 id="bookUpdateTitle">Update ' + escapeHtml(bookEdit.code) + '?</h5>'
        + '<button type="button" class="close" data-dismiss="modal" aria-label="Close">&times;</button></div>'
      + '<div class="modal-body">' + bookEditChangesHtml(bookEditChanges())
        + '<div class="alert alert-warning mb-0"><b>This changes the book in ' + escapeHtml(bookEditPlaces())
        + '</b>, also for students who use it now. There is no Undo button. Removed videos are only hidden and can be put back.</div></div>'
      + '<div class="modal-footer"><button type="button" class="btn btn-secondary" data-dismiss="modal">Cancel</button>'
        + '<button type="button" class="btn btn-success" id="bookUpdateYes"><i class="fa fa-cloud-upload"></i> Update Book</button></div>'
    + '</div></div></div>');
  $('body').append(modal);
  modal.on('hidden.bs.modal', function() { modal.remove(); });
  $('#bookUpdateYes').one('click', function() {
    modal.modal('hide');
    startBookUpdate();
  });
  modal.modal('show');
}

function startBookUpdate() {
  var edit = bookEdit;
  $('#bookEditBody').hide();
  $('#bookEditStatus').html(bookEditNote('alert-info', 'Starting...'));
  // What is kept is the same as what is sent, in case the update fails and is repeated later
  saveBookEdit(function() {
    callBookEdit('POST', 'update', {
      sessionId: edit.sessionId,
      courseCode: edit.code,
      courseName: edit.title,
      version: edit.version,
      thumbnail: edit.thumbnail,
      lessons: edit.lessons.filter(function(lesson) {
        return bookEditLessonKey(lesson) !== bookEditLessonKey(lesson.before);
      }).map(function(lesson) {
        var values = {externalid: lesson.externalid, folder: lesson.folder, videos: bookEditVideos(lesson)};
        BOOK_EDIT_FIELDS.forEach(function(field) { values[field.key] = lesson[field.key]; });
        return values;
      })
    }, function(data) {
      if (bookEdit !== edit) return;
      // Without an answer it may have started all the same
      if (data.status === 'PROCESSING' || data.noAnswer) {
        followBookUpdate(data);
      } else {
        showBookUpdateFailed(data.message);
      }
    });
  });
}

function followBookUpdate(started) {
  var edit = bookEdit;
  var steps = {FILES: 'Step 1 of 2: Preparing the new files', UPDATE: 'Step 2 of 2: Updating the book and all its copies'};
  var show = function(data) {
    $('#bookEditStatus').html('<div class="alert alert-info" role="status"><div class="book-row"><span><i class="fa fa-spinner fa-spin"></i> <b>'
      + (steps[data.step] || 'This book is being uploaded or updated') + '</b>' + (data.total ? ': ' + data.done + ' of ' + data.total + ' files' : '') + '</span>'
      + '<span>' + bookTime(data.seconds || 0) + '</span></div>'
      + '<div class="mt-1">You can close this page, the update goes on.</div></div>');
  };
  $('#bookEditBody').hide();
  show(started);
  waitForBookUploadJob({
    job: 'upload',
    sessionId: edit.sessionId,
    courseCode: edit.code,
    isWanted: function() { return bookEdit === edit && $('#bookEditStatus').length > 0; },
    onProgress: show,
    onSuccess: function(data) { showBookUpdateDone(edit, data); },
    onError: function(message, data) {
      showBookUpdateFailed(data && data.message || message);
    }
  });
}

function showBookUpdateDone(edit, data) {
  // Everything is read again, so the next edit starts from what is in the LMS now
  callBookEdit('GET', 'book', {courseCode: edit.code}, function(answer) {
    if (bookEdit !== edit) return;
    if (isBookFileSaved(answer)) {
      applyBookEditDraft(answer.book, answer.draft);
      renderBookEdit(answer.history || []);
    }
    var changes = data.changes || [];
    $('#bookEditStatus').html(bookResultHtml('success', 'fa-check-circle', data.message || 'The book is updated',
      'Students see it when they open their dashboard again.', changes.length ? bookEditChangesHtml(changes) : ''));
    if (data.missing && data.missing.length) {
      $('#bookEditStatus').append(bookEditNote('alert-warning', 'These copies do not have the lesson, so nothing was changed there: '
        + data.missing.join(', ')));
    }
    $('#bookEditSection')[0].scrollIntoView({block: 'start'});
  });
}

function showBookUpdateFailed(message) {
  $('#bookEditStatus').html(bookResultHtml('danger', 'fa-times-circle', 'The book was not updated',
    (message || 'Something went wrong.') + ' Your changes are kept. Click Update Book to try again.'));
  $('#bookEditBody').show();
  $('#bookEditUpdate').prop('disabled', false);
}
