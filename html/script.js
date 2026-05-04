var ROWS = 2;
var TAGS_PER_ROW = 10;
var HISTORY_KEY = 'tagSearchHistory_v2';
var MAX_HISTORY = 20;
var MAX_TAGS_PER_NOTE = 5;
var DEFAULT_PAGE_SIZE = 25;
var pageSize = DEFAULT_PAGE_SIZE;

var allTags = [];
var selectedTags = {};
var selectedNames = {};
var historyTags = [];
var currentPage = 1;

function tagKey(name, value) {
  return name + '\x00' + (value || '');
}

function parseTagKey(key) {
  var idx = key.indexOf('\x00');
  return { name: key.substring(0, idx), value: key.substring(idx + 1) || '' };
}

function formatTagDisplay(name, value) {
  if (!value) return '#' + name;
  return name + ':' + value;
}

function formatTagForSearch(name, value) {
  if (!value) return '#' + name;
  if (value.indexOf(' ') >= 0 || value.indexOf('"') >= 0 || value.indexOf('(') >= 0 || value.indexOf(')') >= 0) {
    return '#' + name + ' = "' + value.replace(/"/g, '\\"') + '"';
  }
  return '#' + name + ' = ' + value;
}

function loadHistory() {
  try {
    var raw = localStorage.getItem(HISTORY_KEY);
    if (raw) {
      historyTags = JSON.parse(raw);
      if (!Array.isArray(historyTags)) historyTags = [];
    }
  } catch (e) {
    historyTags = [];
  }
}

function saveHistory(selected) {
  var existing = {};
  var newHistory = [];

  selected.forEach(function(s) {
    var k = tagKey(s.name, s.value);
    if (!existing[k]) {
      existing[k] = true;
      newHistory.push(s);
    }
  });

  historyTags.forEach(function(h) {
    var k = tagKey(h.name, h.value);
    if (!existing[k]) {
      existing[k] = true;
      newHistory.push(h);
    }
  });

  historyTags = newHistory.slice(0, MAX_HISTORY);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(historyTags));
  } catch (e) {}
}

function getIcon(type, mime) {
  var icons = { text: '📝', code: '💻', file: '📄', image: '🖼️', search: '🔍', book: '📓', relationMap: '🔗', render: '🎨' };
  if (mime && mime.indexOf('mermaid') >= 0) return '🔷';
  if (type === 'code' && mime && mime.indexOf('javascript') >= 0) return '🟨';
  if (type === 'code' && mime && mime.indexOf('html') >= 0) return '🌐';
  return icons[type] || '📌';
}

async function loadAllTags() {
  try {
    allTags = await api.runOnBackend(function() {
      var rows = api.sql.getRows(
        "SELECT attr.name, COALESCE(attr.value, '') as value, COUNT(*) as cnt " +
        "FROM attributes attr " +
        "WHERE attr.type = 'label' AND attr.isDeleted = 0 " +
        "GROUP BY attr.name, attr.value " +
        "ORDER BY cnt DESC"
      );
      return rows.map(function(r) {
        return { name: r.name, value: r.value, count: r.cnt };
      });
    }, []);
  } catch (e) {
    console.error('Failed to load tags', e);
    allTags = [];
  }
}

function renderTags(filterText) {
  var scored = allTags.map(function(t) {
    var key = tagKey(t.name, t.value);
    var score = t.count;
    var hi = -1;
    for (var j = 0; j < historyTags.length; j++) {
      if (tagKey(historyTags[j].name, historyTags[j].value) === key) {
        hi = j;
        break;
      }
    }
    if (hi >= 0) score += (MAX_HISTORY - hi) * 10;
    return { name: t.name, value: t.value, count: t.count, score: score, key: key };
  });

  if (filterText) {
    var ft = filterText.toLowerCase();
    scored = scored.filter(function(t) {
      return formatTagDisplay(t.name, t.value).toLowerCase().indexOf(ft) >= 0;
    });
  }

  scored.sort(function(a, b) { return b.score - a.score || b.count - a.count; });

  var visible = scored.slice(0, ROWS * TAGS_PER_ROW);

  var rowsContainer = document.getElementById('tag-rows');
  rowsContainer.innerHTML = '';

  if (visible.length === 0) {
    rowsContainer.innerHTML = '<div class="empty-tags">没有匹配的标签</div>';
    return;
  }

  for (var r = 0; r < ROWS; r++) {
    var row = document.createElement('div');
    row.className = 'tag-row';
    var start = r * TAGS_PER_ROW;
    var end = Math.min(start + TAGS_PER_ROW, visible.length);
    if (start >= visible.length) break;

    for (var i = start; i < end; i++) {
      var t = visible[i];
      var chip = document.createElement('button');
      chip.className = 'tag-chip';
      if (selectedTags[t.key]) chip.classList.add('active');
      if (selectedNames[t.name]) chip.classList.add('name-active');

      var ns = document.createElement('span');
      ns.className = 'tag-name';
      ns.textContent = t.name;
      ns.style.cursor = 'pointer';
      (function(n) {
        ns.addEventListener('click', function(e) {
          e.stopPropagation();
          toggleName(n);
        });
      })(t.name);

      chip.appendChild(ns);

      if (t.value) {
        var ss = document.createElement('span');
        ss.className = 'tag-sep';
        ss.textContent = ':';

        var vs = document.createElement('span');
        vs.className = 'tag-value';
        vs.textContent = t.value;
        vs.style.cursor = 'pointer';
        (function(n, v) {
          vs.addEventListener('click', function(e) {
            e.stopPropagation();
            toggleTag(n, v);
          });
        })(t.name, t.value);

        chip.appendChild(ss);
        chip.appendChild(vs);
      }

      if (t.count > 0) {
        var cs = document.createElement('span');
        cs.className = 'tag-count';
        cs.textContent = t.count;
        chip.appendChild(cs);
      }

      row.appendChild(chip);
    }
    rowsContainer.appendChild(row);
  }
}

function toggleTag(name, value) {
  var key = tagKey(name, value);
  if (selectedTags[key]) {
    delete selectedTags[key];
  } else {
    selectedTags[key] = true;
  }
  renderSelectedTagsBar();
  renderTags(document.getElementById('tag-input').value);
  performSearch();
}

function toggleName(name) {
  if (selectedNames[name]) {
    delete selectedNames[name];
  } else {
    selectedNames[name] = true;
  }
  renderSelectedTagsBar();
  renderTags(document.getElementById('tag-input').value);
  performSearch();
}

function clearSelectedTags() {
  selectedTags = {};
  selectedNames = {};
  renderSelectedTagsBar();
  renderTags(document.getElementById('tag-input').value);
  performSearch();
}

function renderSelectedTagsBar() {
  var bar = document.getElementById('selected-tags-bar');
  bar.innerHTML = '';

  var nameKeys = Object.keys(selectedNames);
  var valueKeys = Object.keys(selectedTags);
  if (nameKeys.length === 0 && valueKeys.length === 0) return;

  nameKeys.forEach(function(name) {
    var tag = document.createElement('span');
    tag.className = 'selected-tag';
    tag.style.borderColor = 'rgba(100,200,100,0.5)';
    tag.appendChild(document.createTextNode('#' + name + ' *'));
    var remove = document.createElement('span');
    remove.className = 'remove-tag';
    remove.textContent = '✕';
    remove.addEventListener('click', function(e) {
      e.stopPropagation();
      toggleName(name);
    });
    tag.appendChild(remove);
    bar.appendChild(tag);
  });

  valueKeys.forEach(function(key) {
    var p = parseTagKey(key);
    var tag = document.createElement('span');
    tag.className = 'selected-tag';
    tag.appendChild(document.createTextNode(formatTagDisplay(p.name, p.value)));
    var remove = document.createElement('span');
    remove.className = 'remove-tag';
    remove.textContent = '✕';
    (function(n, v) {
      remove.addEventListener('click', function(e) {
        e.stopPropagation();
        toggleTag(n, v);
      });
    })(p.name, p.value);
    tag.appendChild(remove);
    bar.appendChild(tag);
  });

  var clearBtn = document.createElement('span');
  clearBtn.className = 'selected-tag';
  clearBtn.textContent = '清空全部';
  clearBtn.style.cursor = 'pointer';
  clearBtn.addEventListener('click', clearSelectedTags);
  bar.appendChild(clearBtn);
}

async function performSearch(page) {
  if (page !== undefined) {
    currentPage = page;
  } else {
    currentPage = 1;
  }

  var textQuery = document.getElementById('text-search').value.trim();
  var metaEl = document.getElementById('results-meta');
  var listEl = document.getElementById('results-list');

  metaEl.textContent = '搜索中...';
  listEl.innerHTML = '';

  var parts = [];
  if (textQuery) parts.push(textQuery);

  var nameKeys = Object.keys(selectedNames);
  var valueKeys = Object.keys(selectedTags);

  nameKeys.forEach(function(name) {
    parts.push('#' + name);
  });

  if (valueKeys.length > 0) {
    var byName = {};
    valueKeys.forEach(function(key) {
      var p = parseTagKey(key);
      if (selectedNames[p.name]) return;
      if (!byName[p.name]) byName[p.name] = [];
      byName[p.name].push(p.value);
    });

    for (var name in byName) {
      var values = byName[name];
      if (values.length === 1) {
        parts.push(formatTagForSearch(name, values[0]));
      } else {
        parts.push('(' + values.map(function(v) { return formatTagForSearch(name, v); }).join(' or ') + ')');
      }
    }
  }

  if (parts.length === 0) {
    metaEl.textContent = '请输入搜索内容或选择标签';
    return;
  }

  var searchString = parts.join(' ');
  var offset = (currentPage - 1) * pageSize;

  try {
    var result = await api.runOnBackend(function(searchStr, limit, off) {
      var all = api.searchForNotes(searchStr);
      var total = all.length;
      var pageNotes = all.slice(off, off + limit).map(function(n) {
        var attrs = n.getAttributes();
        var tags = attrs.filter(function(a) { return a.type === 'label'; }).map(function(a) {
          return { name: a.name, value: a.value || '' };
        });
        return { noteId: n.noteId, title: n.title, type: n.type, mime: n.mime, tags: tags };
      });
      return { total: total, notes: pageNotes };
    }, [searchString, pageSize, offset]);

    var notes = result.notes;
    var totalCount = result.total;
    var totalPages = Math.ceil(totalCount / pageSize);

    metaEl.innerHTML = '';
    if (totalPages <= 1) {
      metaEl.textContent = notes.length + ' 条结果';
    } else {
      var nav = document.createElement('div');
      nav.style.display = 'flex';
      nav.style.alignItems = 'center';
      nav.style.gap = '8px';

      var select = document.createElement('select');
      var rootStyle = getComputedStyle(document.documentElement);
      select.style.color = rootStyle.getPropertyValue('--main-text-color').trim() || 'inherit';
      select.style.backgroundColor = rootStyle.getPropertyValue('--main-background-color').trim() || 'transparent';
      select.style.border = '1px solid rgba(128,128,128,0.25)';
      select.style.borderRadius = '4px';
      select.style.padding = '2px 4px';
      select.style.WebkitAppearance = 'none';
      select.style.appearance = 'none';
      select.style.cursor = 'pointer';
      [25, 50, 100, 150, 200, 300].forEach(function(s) {
        var opt = document.createElement('option');
        opt.value = s;
        opt.textContent = '每页 ' + s;
        if (s === pageSize) opt.selected = true;
        select.appendChild(opt);
      });
      select.addEventListener('change', function() {
        pageSize = parseInt(this.value);
        performSearch();
      });
      nav.appendChild(select);

      var info = document.createElement('span');
      info.textContent = '第 ' + currentPage + '/' + totalPages + ' 页，共 ' + totalCount + ' 条';
      nav.appendChild(info);

      if (currentPage > 1) {
        var prevBtn = document.createElement('button');
        prevBtn.textContent = '‹ 上一页';
        prevBtn.style.background = 'none';
        prevBtn.style.border = '1px solid rgba(128,128,128,0.25)';
        prevBtn.style.borderRadius = '4px';
        prevBtn.style.padding = '2px 10px';
        prevBtn.style.color = 'inherit';
        prevBtn.style.cursor = 'pointer';
        (function(p) {
          prevBtn.addEventListener('click', function() { performSearch(p); });
        })(currentPage - 1);
        nav.appendChild(prevBtn);
      }

      if (currentPage < totalPages) {
        var nextBtn = document.createElement('button');
        nextBtn.textContent = '下一页 ›';
        nextBtn.style.background = 'none';
        nextBtn.style.border = '1px solid rgba(128,128,128,0.25)';
        nextBtn.style.borderRadius = '4px';
        nextBtn.style.padding = '2px 10px';
        nextBtn.style.color = 'inherit';
        nextBtn.style.cursor = 'pointer';
        (function(p) {
          nextBtn.addEventListener('click', function() { performSearch(p); });
        })(currentPage + 1);
        nav.appendChild(nextBtn);
      }

      metaEl.appendChild(nav);
    }

    if (notes.length === 0) {
      listEl.innerHTML = '<div class="empty-state"><div class="empty-icon">🔍</div><p>没有找到匹配的笔记</p></div>';
    } else {
      for (var i = 0; i < notes.length; i++) {
        var n = notes[i];
        var item = document.createElement('div');
        item.className = 'note-item';
        (function(id) {
          item.addEventListener('click', function() { api.activateNote(id); });
        })(n.noteId);

        var icon = document.createElement('span');
        icon.className = 'note-icon';
        icon.textContent = getIcon(n.type, n.mime);

        var title = document.createElement('span');
        title.className = 'note-title';
        title.textContent = n.title;
        title.title = n.title;

        item.appendChild(icon);
        item.appendChild(title);

        var resizer = document.createElement('span');
        resizer.className = 'note-resizer';
        item.appendChild(resizer);

        if (n.tags && n.tags.length > 0) {
          var tagsEl = document.createElement('span');
          tagsEl.className = 'note-tags';
          n.tags.slice(0, MAX_TAGS_PER_NOTE).forEach(function(t) {
            var tagEl = document.createElement('span');
            tagEl.className = 'note-tag';
            tagEl.textContent = formatTagDisplay(t.name, t.value);
            tagEl.style.cursor = 'pointer';
            (function(tn, tv) {
              tagEl.addEventListener('click', function(e) {
                e.stopPropagation();
                toggleTag(tn, tv);
              });
            })(t.name, t.value);
            tagsEl.appendChild(tagEl);
          });

          (function(el, item, allTags) {
            el.addEventListener('mouseenter', function() {
              var tip = document.createElement('div');
              tip.className = 'note-tags-tooltip';
              allTags.forEach(function(t) {
                var row = document.createElement('div');
                row.className = 'tooltip-tag-row';
                row.textContent = formatTagDisplay(t.name, t.value);
                row.style.cursor = 'pointer';
                (function(tn, tv) {
                  row.addEventListener('click', function(e) {
                    e.stopPropagation();
                    toggleTag(tn, tv);
                  });
                })(t.name, t.value);
                tip.appendChild(row);
              });
              item.appendChild(tip);
            });
            el.addEventListener('mouseleave', function() {
              var tip = item.querySelector('.note-tags-tooltip');
              if (tip) tip.remove();
            });
          })(tagsEl, item, n.tags);

          item.appendChild(tagsEl);
        }

        listEl.appendChild(item);
      }
    }

    var selectedArray = [];
    valueKeys.forEach(function(key) { selectedArray.push(parseTagKey(key)); });
    saveHistory(selectedArray);
  } catch (e) {
    metaEl.textContent = '搜索失败';
    listEl.innerHTML = '<div class="empty-state"><div class="empty-icon">⚠️</div><p>' + e.message + '</p></div>';
    console.error('Search failed', e);
  }
}

function initResize() {
  var isResizing = false;
  var resizerEl = null;
  var startX = 0;
  var startWidth = 0;

  document.addEventListener('mousedown', function(e) {
    if (e.target.classList.contains('note-resizer')) {
      isResizing = true;
      resizerEl = e.target;
      startX = e.clientX;
      var tags = resizerEl.nextElementSibling;
      startWidth = tags ? tags.offsetWidth : 260;
      e.preventDefault();
    }
  });

  document.addEventListener('mousemove', function(e) {
    if (!isResizing) return;
    var diff = e.clientX - startX;
    var newWidth = startWidth + diff;
    if (newWidth < 60) newWidth = 60;
    if (newWidth > 500) newWidth = 500;
    document.documentElement.style.setProperty('--tags-width', newWidth + 'px');
  });

  document.addEventListener('mouseup', function() {
    if (isResizing) {
      isResizing = false;
      var w = document.documentElement.style.getPropertyValue('--tags-width');
      if (w) {
        try { localStorage.setItem('tagsWidth', w); } catch (e) {}
      }
      resizerEl = null;
    }
  });

  var saved = localStorage.getItem('tagsWidth');
  if (saved) {
    document.documentElement.style.setProperty('--tags-width', saved);
  }
}

function init() {
  loadHistory();
  loadAllTags().then(function() { renderTags(''); });

  document.getElementById('search-btn').addEventListener('click', performSearch);

  document.getElementById('text-search').addEventListener('keydown', function(e) {
    if (e.key === 'Enter') performSearch();
  });

  document.getElementById('tag-input').addEventListener('input', function() {
    renderTags(this.value);
  });

  initResize();
}

init();
