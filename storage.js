/**
 * PayMaster PRO 2026 — storage.js
 * إدارة البيانات والحالة والتخزين المحلي
 */

'use strict';

/* ════════ الحالة العامة للتطبيق ════════ */

/** @type {Array} قائمة الموظفين الحالية */
let emps = JSON.parse(localStorage.getItem('pm_emps'))  || [];

/** @type {Array} الأرشيف الشهري */
let archives = JSON.parse(localStorage.getItem('pm_arch'))  || [];

/** @type {Array} سلة مهملات الموظفين */
let trashEmps = JSON.parse(localStorage.getItem('pm_trash')) || [];

/** @type {Array} سلة مهملات الأرشيف */
let trashArch = JSON.parse(localStorage.getItem('pm_tarch')) || [];

/** @type {boolean} هل التطبيق في وضع عرض الأرشيف؟ */
let isArchiveMode = false;

/** @type {string|null} تاريخ الأرشيف المفتوح حالياً */
let activeArchiveDate = null;

/** @type {number|null} معرّف الموظف المفتوح في الدرج */
let activeId = null;

/** @type {string} الفلتر النشط في سجل الموظف */
let currentFilter = 'all';

/* ════════ دوال الحفظ والجلب ════════ */

/**
 * حفظ جميع البيانات في التخزين المحلي
 */
function save() {
    localStorage.setItem('pm_emps',  JSON.stringify(emps));
    localStorage.setItem('pm_arch',  JSON.stringify(archives));
    localStorage.setItem('pm_trash', JSON.stringify(trashEmps));
    localStorage.setItem('pm_tarch', JSON.stringify(trashArch));
}

/**
 * جلب مصدر البيانات الحالي (الموظفون أو الأرشيف)
 * @returns {Array}
 */
function getDS() {
    if (isArchiveMode) {
        return archives.find(a => a.date === activeArchiveDate).data;
    }
    return emps;
}

/**
 * جلب موظف بمعرّفه من المصدر الحالي
 * @param {number} [id=activeId]
 * @returns {Object|undefined}
 */
function getEmp(id) {
    const empId = (id !== undefined) ? id : activeId;
    return getDS().find(x => x.id === empId);
}

/* ════════ تصدير واستيراد النسخة الاحتياطية ════════ */

/**
 * تصدير جميع البيانات كملف JSON
 */
function exportBackup() {
    const payload = {
        emps,
        archives,
        trashEmps,
        trashArch,
        exported: new Date().toISOString(),
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = `PayMaster_Backup_${new Date().toLocaleDateString('ar-EG').replace(/\//g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast('تم تصدير النسخة الاحتياطية ✅');
}

/**
 * استيراد نسخة احتياطية من ملف JSON
 * @param {Event} event
 */
function importBackup(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();

    reader.onload = function (e) {
        try {
            const data = JSON.parse(e.target.result);
            if (!data.emps) throw new Error('ملف غير صالح');

            Swal.fire({
                icon: 'warning',
                title: '<span style="font-family:Cairo">استعادة النسخة الاحتياطية؟</span>',
                html: `<span style="font-family:Cairo;font-size:13px;">سيتم استبدال جميع البيانات الحالية بالنسخة المؤرخة:<br>
                       <b>${data.exported || 'غير معروف'}</b><br><br>هل أنت متأكد؟</span>`,
                confirmButtonText: 'نعم، استعادة',
                cancelButtonText: 'إلغاء',
                showCancelButton: true,
            }).then(r => {
                if (r.isConfirmed) {
                    emps      = data.emps      || [];
                    archives  = data.archives  || [];
                    trashEmps = data.trashEmps || [];
                    trashArch = data.trashArch || [];
                    save();
                    render();
                    toast('تمت الاستعادة بنجاح ✅');
                }
            });
        } catch (err) {
            toast('ملف غير صالح أو تالف ❌', 'error');
        }

        event.target.value = '';
    };

    reader.readAsText(file);
}