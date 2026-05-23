/**
 * PayMaster PRO 2026 — app.js
 * نقطة الدخول الرئيسية: التهيئة والتفاعلات العامة
 *
 * التحسينات المُطبَّقة:
 *  1. استبدال onkeydown/onload بـ addEventListener لتجنب تعارض الملفات
 *  2. Null Safety كاملة — يعتمد على getEl() المعرّفة في actions.js
 *  3. التحقق من تعريف الدوال الخارجية قبل استدعائها عبر safeCall()
 *  4. منع Scroll أثناء التنقل بالأسهم (preventDefault)
 *  5. شرط isNavigable يتأكد أن العنصر جزء من منظومة التنقل
 *  6. توثيق اتجاه الأسهم في RTL layout
 *
 * ملاحظة: safeCall() و getEl() معرّفتان في actions.js الذي يُحمَّل قبل هذا الملف
 */

'use strict';

/* ════════════════════════════════════════════
   الثوابت والإعدادات
════════════════════════════════════════════ */

/**
 * معرّفات الحقول التي يُشغِّل فيها Enter دوالَّها الخاصة
 * وليس الإضافة الفورية للموظف
 */
const ENTER_SKIP_IDS = Object.freeze([
    'extraHours',
    'lateMinutes',
    'med-amount',
    'med-hospital',
    'med-desc',
    'emp-leave',
    'emp-hours',
    'emp-ins-base',
    'emp-friday-days',
    'emp-monthly-loan',
]);

/* ════════════════════════════════════════════
   معالج لوحة المفاتيح
════════════════════════════════════════════ */

/**
 * يتحقق إن كان العنصر جزءاً من منظومة التنقل بالأسهم
 * أي يمتلك data-row وdata-col صريحَين.
 * @param {HTMLElement} el
 * @returns {boolean}
 */
function isNavigable(el) {
    return el.dataset.row !== undefined && el.dataset.col !== undefined;
}

/**
 * معالج أحداث لوحة المفاتيح العام.
 * @param {KeyboardEvent} e
 */
function handleKeyDown(e) {
    const active = document.activeElement;
    if (!active) return;

    const isInput = active.tagName === 'INPUT';

    /* ── منع سلوك ArrowUp/Down الافتراضي داخل حقول الأرقام ── */
    if (
        active.type === 'number' &&
        (e.key === 'ArrowUp' || e.key === 'ArrowDown')
    ) {
        e.preventDefault();
        return;
    }

    /* ── Enter: إضافة موظف أو نقر الزر النشط ── */
    if (e.key === 'Enter') {
        if (isInput && !ENTER_SKIP_IDS.includes(active.id)) {
            e.preventDefault();
            safeCall('addEmp');
            return;
        }

        if (active.tagName === 'BUTTON') {
            active.click();
            return;
        }
    }

    /* ── الأسهم الأفقية داخل حقل نصي: سلوك افتراضي (cursor movement) ── */
    if (isInput && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) return;

    /* ── Guard: التنقل بالأسهم فقط لعناصر منظومة التنقل ── */
    if (!isNavigable(active)) return;

    /* ── حساب الموقع المستهدف ──
     * التخطيط بالعربية (RTL):
     *   ArrowLeft  → c++ (انتقال لليسار = عمود أعلى رقماً في RTL)
     *   ArrowRight → c-- (انتقال لليمين = عمود أقل رقماً في RTL)
     */
    let r = parseInt(active.dataset.row, 10);
    let c = parseInt(active.dataset.col, 10);

    switch (e.key) {
        case 'ArrowLeft':  c++;                      break; // RTL: يسار → رقم أكبر
        case 'ArrowRight': c = Math.max(c - 1, 0);  break; // RTL: يمين → رقم أصغر
        case 'ArrowDown':  r++;                      break;
        case 'ArrowUp':    r = Math.max(r - 1, 0);  break;
        default:           return;
    }

    /* منع تمرير الصفحة أثناء التنقل */
    e.preventDefault();

    const target = document.querySelector(`[data-row="${r}"][data-col="${c}"]`);
    if (target) target.focus();
}

/* ════════════════════════════════════════════
   تهيئة التطبيق
════════════════════════════════════════════ */

/**
 * ينفَّذ فور اكتمال تحميل الـ DOM.
 * يضبط التاريخ، يُفعِّل المستمعين، ويرسم الواجهة.
 */
function initApp() {

    /* ── ضبط تاريخ اليوم في منتقي التاريخ ── */
    const logDatePicker = getEl('logDatePicker');
    if (logDatePicker) {
        const today = new Date();
        const yyyy  = today.getFullYear();
        const mm    = String(today.getMonth() + 1).padStart(2, '0');
        const dd    = String(today.getDate()).padStart(2, '0');
        logDatePicker.value = `${yyyy}-${mm}-${dd}`;
    }

    /* ── تفعيل مستمعي المعاينة في الدرج ── */
    safeCall('setupPreviewListeners');

    /* ── رسم الواجهة الأولية ── */
    safeCall('render');
    safeCall('updateArchiveUI');

    /* ── تركيز حقل الاسم ── */
    const nameInput = getEl('nameInput');
    if (nameInput) nameInput.focus();
}

/* ════════════════════════════════════════════
   تسجيل المستمعين العامين
   (addEventListener بدلاً من onX لتجنب التعارض)
════════════════════════════════════════════ */

document.addEventListener('keydown', handleKeyDown);
document.addEventListener('DOMContentLoaded', initApp);
