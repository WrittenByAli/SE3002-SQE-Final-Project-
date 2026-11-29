/* SQE accessibility override for the Room Booking search screen.
 * Loaded through Indico's CUSTOMIZATION_DIR/js mechanism; it does not change Indico's source.
 * The permanent fix belongs in SidebarMenu.jsx and BookingBootstrapForm.jsx.
 */
(function() {
  'use strict';

  if (!window.location.pathname.startsWith('/rooms')) {
    return;
  }

  var nextId = 0;

  function set(el, name, value) {
    if (el.getAttribute(name) !== value) {
      el.setAttribute(name, value);
    }
  }

  function all(selector) {
    return Array.prototype.slice.call(document.querySelectorAll(selector));
  }

  function makeKeyboardButton(el) {
    set(el, 'role', 'button');
    set(el, 'tabindex', '0');
    set(el, 'data-sqe-button', 'true');
  }

  function apply() {
    // WCAG 2.1.1 / 4.1.2: the menu trigger is a bare <div> with a click handler
    all('[class*="sidebar-button"] > div').forEach(function(trigger) {
      makeKeyboardButton(trigger);
      set(trigger, 'aria-label', 'Room Booking menu');
    });

    // WCAG 2.1.1: menu entries are <a> elements without href. Focusable only while the menu is open.
    all('.ui.sidebar > a.item').forEach(function(item) {
      if (item.parentElement.classList.contains('visible')) {
        makeKeyboardButton(item);
      } else {
        item.removeAttribute('tabindex');
      }
    });

    // WCAG 1.3.1 / 4.1.2: radio labels are visible but not associated with their inputs
    all('.ui.radio.checkbox').forEach(function(box) {
      var input = box.querySelector('input[type="radio"]');
      var label = box.querySelector('label');
      if (input && label) {
        if (!label.id) {
          nextId += 1;
          label.id = 'sqe-radio-label-' + nextId;
        }
        set(input, 'aria-labelledby', label.id);
      }
    });

    // WCAG 3.3.2: date and time fields have no programmatic label
    all('ind-date-picker input[type="text"]').forEach(function(input) {
      var name = 'Booking date';
      if (input.hasAttribute('data-range-start')) {
        name = 'Start date';
      } else if (input.hasAttribute('data-range-end')) {
        name = 'End date';
      }
      set(input, 'aria-label', name);
    });
    all('.ui.search.dropdown > input.search')
      .filter(function(input) {
        return /^\d{1,2}:\d{2}/.test(input.value);
      })
      .forEach(function(input, index) {
        set(input, 'aria-label', index % 2 === 0 ? 'Start time' : 'End time');
      });

    // WCAG 1.1.1 / 2.4.4: the logo link has no text; the avatar repeats the adjacent user name
    all('.indico-top-bar-logo img').forEach(function(img) {
      set(img, 'alt', 'Indico home');
    });
    all('img.ui.avatar.image:not([alt])').forEach(function(img) {
      set(img, 'alt', '');
    });
  }

  document.addEventListener('keydown', function(event) {
    var target = event.target;
    if ((event.key === 'Enter' || event.key === ' ') && target.matches('[data-sqe-button]')) {
      event.preventDefault();
      target.click();
    }
  });

  function start() {
    apply();
    new MutationObserver(apply).observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class'],
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
