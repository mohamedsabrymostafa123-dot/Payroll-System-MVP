/**
 * PayMaster PRO 2026 — actions.js
 * العمليات الأساسية: حضور، سجلات، موظفون، أرشيف، سلة
 *
 * [v2 — تحديثات المتطلبات الستة]
 *  1. [جديد] Early Closure Protection: حماية من إغلاق الشهر مبكراً
 *  2. [جديد] Archive Time Machine: وضع عرض الأرشيف التفاعلي + banner
 *  3. [جديد] Write-Protection + Audit Log: كل تعديل على الأرشيف يُوثَّق
 *  4. [جديد] archiveWriteGuard: دالة مركزية لحماية التعديلات المتلفة
 *  5. [جديد] exportToExcel: تصدير كشف رواتب كامل بصيغة CSV
 *  6. [جديد] توقيع المطوّر في كل المخرجات
 *
 * الثوابت الموجودة:
 *  - safeCall / getEl / getLogDate / quickLog / addLogSmart
 *  - archiveMonth (محدّثة بـ Early Closure + executeArchivingProcess)
 *  - viewArchive (محدّثة لـ Time Machine)
 *  - exitArchiveMode (محدّثة لإخفاء Banner)
 */

'use strict';

/* ════════════════════════════════════════════
   أدوات مساعدة محلية
════════════════════════════════════════════ */

function safeCall(fnName, ...args) {
    if (typeof window[fnName] === 'function') {
        window[fnName](...args);
    } else {
        console.warn(`[PayMaster] الدالة "${fnName}" غير معرَّفة أو لم تُحمَّل بعد.`);
    }
}

function getEl(id) {
    const el = document.getElementById(id);
    if (!el) console.warn(`[PayMaster] العنصر #${id} غير موجود في DOM.`);
    return el;
}

/* ════════════════════════════════════════════
   إدارة التاريخ
════════════════════════════════════════════ */

function getLogDate() {
    const picker = getEl('logDatePicker');
    if (!picker || !picker.value) return new Date().toLocaleDateString('ar-EG');
    const [y, m, d] = picker.value.split('-');
    return new Date(y, m - 1, d).toLocaleDateString('ar-EG');
}

function getLogDateObj() {
    const picker = getEl('logDatePicker');
    if (!picker || !picker.value) return new Date();
    const [y, m, d] = picker.value.split('-');
    return new Date(y, m - 1, d);
}

function onDateChange() {
    render(getDS());
}

/* ════════════════════════════════════════════
   التحقق من الشهر المؤرشف
════════════════════════════════════════════ */

function isArchivedMonth(dateStr) {
    const parts = dateStr.split('/');
    if (parts.length < 3) return false;
    const d  = new Date(parts[2], parts[1] - 1, parts[0]);
    const mn = d.toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' });
    return archives.some(a => a.date.startsWith(mn));
}

function alertArchivedMonth() {
    Swal.fire({
        icon: 'error',
        title: '<span style="font-family:Cairo">شهر مؤرشف 🔒</span>',
        html:  '<span style="font-family:Cairo;font-size:14px;">هذا الشهر مؤرشف ومغلق. استخدم وضع الأرشيف لعرضه أو تعديله بعد التأكيد.</span>',
        confirmButtonText: 'حسناً',
    });
}

/* ════════════════════════════════════════════
   [جديد] حماية التعديلات على الأرشيف (Write-Protection + Audit Log)
   ─────────────────────────────────────────────
   كل عملية مُتلِفة (تعديل/حذف) على الأرشيف تمر عبر هذه الدالة.
   إذا أكّد المستخدم:
    1. يُنفَّذ الـ callback على بيانات الأرشيف مباشرةً
    2. يُسجَّل الحدث في archive.auditLog مع ختم زمني
    3. يُحفَظ كل شيء في localStorage
════════════════════════════════════════════ */

/**
 * @param {string}   actionLabel  - وصف الإجراء للسجل
 * @param {Function} callback     - الدالة التي تُعدِّل البيانات فعلياً
 */
async function archiveWriteGuard(actionLabel, callback) {
    const result = await Swal.fire({
        icon: 'warning',
        title: '<span style="font-family:Cairo">⚠️ تعديل على سجل مغلق</span>',
        html: `<span style="font-family:Cairo;font-size:13px;">
                   أنت تقوم بتعديل بيانات <b>شهر مؤرشف ومغلق</b>.<br><br>
                   الإجراء: <b style="color:#f59e0b">${esc(actionLabel)}</b><br><br>
                   سيُسجَّل هذا التعديل في سجل المراجعة مع التاريخ والوقت.
               </span>`,
        showCancelButton: true,
        confirmButtonColor: '#e11d48',
        confirmButtonText: 'موافق — تعديل مع التوثيق',
        cancelButtonText: 'إلغاء',
    });

    if (!result.isConfirmed) return;

    /* تنفيذ التعديل */
    callback();

    /* تسجيل الحدث في Audit Log */
    const arch = archives.find(a => a.date === activeArchiveDate);
    if (arch) {
        if (!arch.auditLog) arch.auditLog = [];
        arch.auditLog.push({
            action:    actionLabel,
            timestamp: new Date().toLocaleString('ar-EG'),
            isoTime:   new Date().toISOString(),
        });
    }

    save();
}

/* ════════════════════════════════════════════
   الحضور السريع
════════════════════════════════════════════ */

async function quickLog(empId, type) {
    const ds         = getDS();
    const e          = ds.find(x => x.id === empId);
    const chosenDate = getLogDate();

    /* حماية الشهر المؤرشف (وضع غير الأرشيف) */
    if (!isArchiveMode && isArchivedMonth(chosenDate)) {
        alertArchivedMonth();
        return;
    }

    const doLog = () => {
        const chosenDateObj = getLogDateObj();
        const dayName       = chosenDateObj.toLocaleDateString('ar-EG', { weekday: 'long' });

        e.logs = e.logs.filter(
            l => !(l.date === chosenDate && ['h', 'g', 'm', 'r', 'v'].includes(l.type))
        );

        const labels = { h: 'حضور', g: 'غياب', m: 'مرضي', r: 'رسمي', v: 'إجازة رسمية/عيد' };
        const dr = dayRate(e);
        const cashVal = type === 'g' ? Math.round(dr) : undefined;
        const note    = type === 'g'
            ? `غياب بدون إذن = خصم ${Math.round(dr).toLocaleString()} ج.م`
            : labels[type];

        const logEntry = {
            type,
            val:    1,
            note,
            date:   chosenDate,
            dayName,
            logId:  Date.now() + Math.random(),
        };
        if (cashVal !== undefined) logEntry.cashVal = cashVal;

        e.logs.push(logEntry);
        render(ds);
        toast(`تم تسجيل ${labels[type]} ✅`);
    };

    if (isArchiveMode) {
        await archiveWriteGuard(`تسجيل ${type === 'h' ? 'حضور' : type === 'g' ? 'غياب' : type} — ${e.name} — ${chosenDate}`, doLog);
    } else {
        doLog();
    }
}

function clearDayLog(empId) {
    const ds         = getDS();
    const e          = ds.find(x => x.id === empId);
    const chosenDate = getLogDate();

    if (!isArchiveMode && isArchivedMonth(chosenDate)) { alertArchivedMonth(); return; }

    const doClear = () => {
        const before = e.logs.length;
        e.logs = e.logs.filter(
            l => !(l.date === chosenDate && ['h', 'g', 'm', 'r', 'v'].includes(l.type))
        );
        if (e.logs.length < before) {
            save();
            render(ds);
            toast('تم مسح حالة اليوم 🗑️', 'info');
        }
    };

    if (isArchiveMode) {
        archiveWriteGuard(`مسح حالة يوم — ${e.name} — ${chosenDate}`, doClear);
    } else {
        doClear();
    }
}

/* ════════════════════════════════════════════
   إضافة موظف جديد
════════════════════════════════════════════ */

function addEmp() {
    if (isArchiveMode) return;

    const n = getEl('nameInput');
    const j = getEl('jobInput');
    const s = getEl('salaryInput');

    if (!n || !s) return;
    if (!n.value.trim() || !s.value) return;

    const sal = parseFloat(s.value);
    if (isNaN(sal) || sal <= 0) return;

    emps.push({
        id: Date.now() + Math.random(),
        name: n.value.trim(),
        job:  j?.value.trim() || 'عامل',
        salary: sal,
        logs: [],
        settings: {
            divisor:           30,
            dailyHours:        8,
            leaveBalance:      0,
            insuranceEnabled:  false,
            taxEnabled:        false,
            martyrsEnabled:    false,
            insuranceBase:     sal,
            fridayWorkEnabled: false,
            fridayDaysCount:   0,
            loanBalance:       0,
            monthlyLoanInput:  0,
        },
    });

    emps.sort((a, b) => b.salary - a.salary);
    n.value = '';
    if (j) j.value = '';
    s.value = '';
    render();
    n.focus();
    toast('تمت إضافة الموظف ✅');
}

/* ════════════════════════════════════════════
   إضافة سجل مالي / جزاء
════════════════════════════════════════════ */

async function addLogSmart(type, note, fixedVal = null, isMaster = false) {
    const e  = getEmp();
    const dr = dayRate(e);

    if (!isArchiveMode && isArchivedMonth(getLogDate())) { alertArchivedMonth(); return; }

    if (type === 'deduct') {
        const totalDeductDays = e.logs
            .filter(l => l.type === 'deduct')
            .reduce((acc, l) => acc + l.val, 0);
        const newVal = parseFloat(fixedVal || 0);

        if (totalDeductDays + newVal > 5) {
            Swal.fire({
                icon: 'warning',
                title: '<span style="font-family:Cairo">تنبيه قانوني ⚠️</span>',
                html: `<span style="font-family:Cairo;font-size:14px;">
                    إجمالي الجزاءات هذا الشهر (<b>${totalDeductDays} أيام</b>) +
                    المطلوب إضافته (<b>${newVal} أيام</b>) تتجاوز الحد القانوني لـ
                    <b>5 أيام</b> بموجب قانون العمل المصري.<br><br>
                    لا يمكن توقيع هذا الجزاء الشهر الحالي.</span>`,
                confirmButtonText: 'فهمت',
            });
            return;
        }
    }

    const disabledAttr = isMaster
        ? 'disabled style="background:rgba(255,255,255,.05);cursor:not-allowed;"'
        : '';

    const { value: fv } = await Swal.fire({
        title: `<span style="font-family:Cairo">${note}</span>`,
        html: `<input id="sw-v" class="swal2-input text-center" placeholder="القيمة"
                      value="${fixedVal || ''}" ${disabledAttr}>
               <input id="sw-a" class="swal2-input text-center" placeholder="اسم المسئول">`,
        confirmButtonText: 'تأكيد',
        cancelButtonText: 'إلغاء',
        showCancelButton: true,
        focusConfirm: false,
        preConfirm: () => [
            document.getElementById('sw-v').value,
            document.getElementById('sw-a').value,
        ],
    });

    if (fv && fv[1]) {
        const val  = parseFloat(fv[0] || fixedVal);
        const cash = type === 'deduct' ? Math.round(val * dr) : Math.round(val);

        const chosenDate    = getLogDate();
        const chosenDateObj = getLogDateObj();

        const doAdd = () => {
            e.logs.push({
                type,
                val,
                cashVal: cash,
                note:    `${note} (${val}) = ${cash.toLocaleString()} ج.م`,
                admin:   fv[1],
                date:    chosenDate,
                dayName: chosenDateObj.toLocaleDateString('ar-EG', { weekday: 'long' }),
                logId:   Date.now() + Math.random(),
            });
            render(getDS());
            openDrawer(activeId);
            toast('تم ✅');
        };

        if (isArchiveMode) {
            await archiveWriteGuard(`${note} — ${e.name} — ${cash.toLocaleString()} ج.م`, doAdd);
        } else {
            doAdd();
        }
    }
}

/* ════════════════════════════════════════════
   الساعات الإضافية
════════════════════════════════════════════ */

async function calculateExtraSmart() {
    const e       = getEmp();
    const hoursEl = getEl('extraHours');
    if (!hoursEl || !hoursEl.value) return;

    const hrs   = hoursEl.value;
    const otEl  = getEl('otType');
    const mult  = otEl ? parseFloat(otEl.value) : 1.25;
    const otLbl = { '1.35': 'نهاري', '1.70': 'ليلي', '2.0': 'عطلة/عيد' };

    const { value: admin } = await Swal.fire({
        title: 'تسجيل ساعات إضافية',
        input: 'text',
        inputPlaceholder: 'اسم المسئول',
        confirmButtonText: 'تأكيد',
    });

    if (admin) {
        const cash          = Math.round(parseFloat(hrs) * hourRate(e) * mult);
        const chosenDate    = getLogDate();
        const chosenDateObj = getLogDateObj();

        const doAdd = () => {
            e.logs.push({
                type: 'extra',
                val:  parseFloat(hrs),
                cashVal: cash,
                otMult:  mult,
                note:    `إضافي ${otLbl[String(mult)] || ''} (${hrs}س × ${mult}) = ${cash.toLocaleString()} ج.م`,
                admin,
                date:    chosenDate,
                dayName: chosenDateObj.toLocaleDateString('ar-EG', { weekday: 'long' }),
                logId:   Date.now() + Math.random(),
            });
            hoursEl.value = '';
            const otPreview = getEl('otPreview');
            if (otPreview) otPreview.classList.add('hidden');
            render(getDS());
            openDrawer(activeId);
            toast('تم إضافة الإضافي ✅');
        };

        if (isArchiveMode) {
            await archiveWriteGuard(`ساعات إضافية — ${e.name} — ${cash.toLocaleString()} ج.م`, doAdd);
        } else {
            doAdd();
        }
    }
}

/* ════════════════════════════════════════════
   تسجيل التأخير
════════════════════════════════════════════ */

async function addLateness() {
    const e      = getEmp();
    const minsEl = getEl('lateMinutes');
    if (!minsEl || !minsEl.value) return;

    const mins = minsEl.value;

    const { value: admin } = await Swal.fire({
        title: 'تسجيل تأخير',
        input: 'text',
        inputPlaceholder: 'اسم المسئول',
        confirmButtonText: 'تأكيد',
    });

    if (admin) {
        const cash          = Math.round((parseFloat(mins) / 60) * hourRate(e));
        const chosenDate    = getLogDate();
        const chosenDateObj = getLogDateObj();

        const doAdd = () => {
            e.logs.push({
                type: 'late',
                val:  parseFloat(mins),
                cashVal: cash,
                note:    `تأخير (${mins} دقيقة) = ${cash.toLocaleString()} ج.م`,
                admin,
                date:    chosenDate,
                dayName: chosenDateObj.toLocaleDateString('ar-EG', { weekday: 'long' }),
                logId:   Date.now() + Math.random(),
            });
            minsEl.value = '';
            const latePreview = getEl('latePreview');
            if (latePreview) latePreview.classList.add('hidden');
            render(getDS());
            openDrawer(activeId);
            toast('تم تسجيل التأخير ✅');
        };

        if (isArchiveMode) {
            await archiveWriteGuard(`تأخير — ${e.name} — ${mins} دقيقة`, doAdd);
        } else {
            doAdd();
        }
    }
}

/* ════════════════════════════════════════════
   الفواتير الطبية
════════════════════════════════════════════ */

async function addMedicalExpense() {
    const e          = getEmp();
    const hospitalEl = getEl('med-hospital');
    const descEl     = getEl('med-desc');
    const amountEl   = getEl('med-amount');

    if (!hospitalEl || !amountEl) return;

    const hospital = hospitalEl.value.trim();
    const desc     = descEl?.value.trim() || '';
    const amount   = parseFloat(amountEl.value);

    if (!hospital || !amount || isNaN(amount)) {
        toast('أدخل اسم المستشفى والمبلغ', 'warning');
        return;
    }

    const chosenDate    = getLogDate();
    const chosenDateObj = getLogDateObj();

    const doAdd = () => {
        e.logs.push({
            type: 'medical',
            val:  amount,
            cashVal: amount,
            note:    `علاج - ${hospital}${desc ? ' | ' + desc : ''} = ${amount.toLocaleString()} ج.م`,
            date:    chosenDate,
            dayName: chosenDateObj.toLocaleDateString('ar-EG', { weekday: 'long' }),
            logId:   Date.now() + Math.random(),
        });
        hospitalEl.value = '';
        if (descEl)   descEl.value   = '';
        amountEl.value   = '';
        render(getDS());
        openDrawer(activeId);
        switchTab('medical');
        toast('تم تسجيل الفاتورة ✅');
    };

    if (isArchiveMode) {
        await archiveWriteGuard(`فاتورة طبية — ${e.name} — ${amount.toLocaleString()} ج.م`, doAdd);
    } else {
        doAdd();
    }
}

/* ════════════════════════════════════════════
   حذف سجل
════════════════════════════════════════════ */

function deleteLog(logId) {
    const doDelete = () => {
        const e = getEmp();
        e.logs  = e.logs.filter(l => l.logId !== logId);
        save();
        render(getDS());
        safeCall('renderHistoryItems');
        safeCall('renderMedicalLogs');
        safeCall('refreshDrawerCalc');
        toast('تم حذف السجل 🗑️', 'info');
    };

    if (isArchiveMode) {
        const e   = getEmp();
        const log = e.logs.find(l => l.logId === logId);
        archiveWriteGuard(`حذف سجل — ${e.name} — ${log?.note || logId}`, doDelete);
        return;
    }

    Swal.fire({
        title: '<span style="font-family:Cairo">حذف هذا السجل؟</span>',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#ef4444',
        confirmButtonText: 'حذف',
        cancelButtonText: 'إلغاء',
    }).then(r => {
        if (r.isConfirmed) doDelete();
    });
}

/* ════════════════════════════════════════════
   [محدَّثة] إغلاق الشهر — مع Early Closure Protection
════════════════════════════════════════════ */

/**
 * المنطق الفعلي للأرشفة — يُستدعى بعد التأكيدات فقط
 */
function executeArchivingProcess() {
    const snapshot = JSON.parse(JSON.stringify(emps));

    try {
        const now         = new Date();
        const archiveDate = now.toLocaleDateString('ar-EG');
        const mn          = now.toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' });

        const frozenSnapshot = snapshot.map(e => {
            const calc = calcSalary(e);
            return {
                ...e,
                baseSalary:       e.salary,
                calculatedSalary: { ...calc },
            };
        });

        const updated = emps.map(e => {
            const { change, monthlyLoanDeducted } = calcSalary(e);
            const sal          = e.salary;
            const prevSettings = e.settings || {};

            const carryLogs = change > 0
                ? [{
                    type:    'bonus',
                    val:     change,
                    cashVal: change,
                    note:    `باقي مرحل من ${mn}`,
                    admin:   'System',
                    date:    archiveDate,
                    dayName: '',
                    logId:   Date.now() + Math.random(),
                }]
                : [];

            const oldBalance     = prevSettings.loanBalance      || 0;
            const newLoanBalance = Math.max(0, oldBalance - monthlyLoanDeducted);

            return {
                ...e,
                logs: carryLogs,
                settings: {
                    ...prevSettings,
                    insuranceBase:   prevSettings.insuranceBase || sal,
                    fridayDaysCount: 0,
                    loanBalance:     newLoanBalance,
                },
            };
        });

        archives.push({
            date:     mn + ' - ' + archiveDate,
            data:     frozenSnapshot,
            auditLog: [],
        });

        emps = updated;
        save();
        render();
        updateArchiveUI();
        toast('تم الترحيل ✅ — تم تحديث أرصدة السلف');

    } catch (err) {
        console.error('[PayMaster] خطأ أثناء إغلاق الشهر:', err);
        Swal.fire({
            icon: 'error',
            title: '<span style="font-family:Cairo">حدث خطأ</span>',
            html: '<span style="font-family:Cairo;font-size:14px;">لم يتم إغلاق الشهر. البيانات محفوظة كما هي.</span>',
            confirmButtonText: 'حسناً',
        });
    }
}

/**
 * [محدَّثة] archiveMonth — تتحقق من اكتمال الشهر قبل الأرشفة
 */
function archiveMonth() {
    if (emps.length === 0) return;

    const now        = new Date();
    const mn         = now.toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' });
    const today      = now.getDate();
    const lastDay    = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const isEarlyClose = today < lastDay;

    /* تأكيد الإغلاق الرئيسي */
    const fireMainConfirm = () => {
        Swal.fire({
            title: '<span style="font-family:Cairo">إغلاق الشهر؟</span>',
            html: `<span style="font-family:Cairo;font-size:14px;">
                       سيتم أرشفة <b>${mn}</b> وترحيل الفكة وتحديث أرصدة السلف تلقائياً.
                   </span>`,
            icon: 'warning',
            showCancelButton: true,
            confirmButtonText: 'إغلاق وترحيل',
            cancelButtonText: 'إلغاء',
        }).then(r => {
            if (r.isConfirmed) executeArchivingProcess();
        });
    };

    if (isEarlyClose) {
        /* [جديد] تحذير الإغلاق المبكر */
        Swal.fire({
            icon: 'warning',
            title: '<span style="font-family:Cairo">⚠️ إغلاق مبكر!</span>',
            html: `<span style="font-family:Cairo;font-size:14px;">
                       أنت تحاول إغلاق الشهر الحالي قبل نهايته الفعلية.<br><br>
                       <b>اليوم:</b> ${today} | <b>آخر يوم في الشهر:</b> ${lastDay}<br><br>
                       هل تريد الاستمرار على أي حال؟
                   </span>`,
            showCancelButton: true,
            confirmButtonColor: '#e11d48',
            confirmButtonText: 'نعم، إغلاق مبكر',
            cancelButtonText: 'لا، انتظر',
        }).then(r => {
            if (r.isConfirmed) fireMainConfirm();
        });
    } else {
        fireMainConfirm();
    }
}

/* ════════════════════════════════════════════
   [محدَّثة] عرض الأرشيف — Time Machine Mode
════════════════════════════════════════════ */

/**
 * فتح أرشيف شهر في وضع Time Machine التفاعلي
 * يحوّل التطبيق بالكامل لعرض بيانات الأرشيف ويُظهر بانر التنبيه
 * @param {string} date
 */
function viewArchive(date) {
    const arch = archives.find(a => a.date === date);
    if (!arch) return;

    /* ── تفعيل وضع الأرشيف ── */
    isArchiveMode      = true;
    activeArchiveDate  = date;

    /* ── إظهار بانر الأرشيف وإخفاء أدوات التحرير ── */
    const banner     = getEl('archiveBanner');
    const addBox     = getEl('addBox');
    const archiveBtn = getEl('archiveBtn');
    const exitBtn    = getEl('exitArchive');

    if (banner) {
        getEl('archiveBannerDate').innerText = date;

        /* عرض Audit Log إذا وُجد */
        const auditEl = getEl('archiveAuditCount');
        if (auditEl) {
            const count = arch.auditLog?.length || 0;
            auditEl.innerText = count > 0 ? `(${count} تعديل بعد الإغلاق)` : '';
        }
        banner.classList.remove('hidden');
    }

    if (addBox)     addBox.style.display = 'none';
    if (archiveBtn) archiveBtn.classList.add('hidden');
    if (exitBtn)    exitBtn.classList.remove('hidden');

    /* ── رسم بيانات الأرشيف في الجدول ── */
    render(arch.data);

    Swal.fire({
        toast: true,
        position: 'top',
        showConfirmButton: false,
        timer: 3000,
        icon: 'info',
        title: `<span style="font-family:Cairo;font-size:13px">🔒 وضع الأرشيف — ${date} — التعديلات مسموحة بتأكيد مسبق</span>`,
        background: '#1e293b',
        color: '#e8f0fb',
    });
}

/** الخروج من وضع عرض الأرشيف */
function exitArchiveMode() {
    isArchiveMode     = false;
    activeArchiveDate = null;

    const banner     = getEl('archiveBanner');
    const addBox     = getEl('addBox');
    const archiveBtn = getEl('archiveBtn');
    const exitBtn    = getEl('exitArchive');

    if (banner)     banner.classList.add('hidden');
    if (addBox)     addBox.style.display = 'flex';
    if (archiveBtn) archiveBtn.classList.remove('hidden');
    if (exitBtn)    exitBtn.classList.add('hidden');

    render();
}

/* ════════════════════════════════════════════
   Audit Log Viewer
════════════════════════════════════════════ */

/** عرض سجل التعديلات على الأرشيف الحالي */
function showAuditLog() {
    if (!isArchiveMode) return;
    const arch = archives.find(a => a.date === activeArchiveDate);
    if (!arch) return;

    const logs = arch.auditLog || [];
    if (logs.length === 0) {
        Swal.fire({
            title: '<span style="font-family:Cairo">سجل المراجعة</span>',
            html:  '<span style="font-family:Cairo">لا توجد تعديلات بعد إغلاق الشهر.</span>',
            icon:  'info',
        });
        return;
    }

    const rows = logs.map((l, i) => `
        <div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid rgba(255,255,255,.06);font-size:12px;">
            <span style="color:#94a3b8">${i + 1}. ${esc(l.action)}</span>
            <span style="color:#f59e0b;white-space:nowrap;margin-right:8px">${esc(l.timestamp)}</span>
        </div>
    `).join('');

    Swal.fire({
        title: `<span style="font-family:Cairo">سجل المراجعة — ${esc(activeArchiveDate)}</span>`,
        html:  `<div style="font-family:Cairo;text-align:right;max-height:380px;overflow-y:auto;">${rows}</div>`,
        width: 600,
        showConfirmButton: false,
        showCloseButton: true,
    });
}

/* ════════════════════════════════════════════
   [جديد] تصدير Excel / CSV
════════════════════════════════════════════ */

/**
 * تصدير كشف الرواتب كملف CSV متوافق مع Excel
 * يعمل في وضع الشهر الحالي ووضع الأرشيف
 */
function exportToExcel() {
    const ds = isArchiveMode
        ? archives.find(a => a.date === activeArchiveDate)?.data
        : emps;

    if (!ds || ds.length === 0) {
        toast('لا توجد بيانات للتصدير', 'warning');
        return;
    }

    const monthLabel = isArchiveMode
        ? activeArchiveDate
        : new Date().toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' });

    /* ── رأس الجدول ── */
    const headers = [
        'م',
        'اسم الموظف',
        'الوظيفة',
        'الأجر الأساسي',
        'إجمالي المستحقات',
        'التأمينات الاجتماعية',
        'كسب العمل (الضريبة)',
        'صندوق الشهداء',
        'السلف المستقطعة',
        'خصم قسط السلفة الشهري',
        'صافي المرتب',
        'الفكة المرحّلة',
    ];

    /* ── صفوف البيانات ── */
    const rows = ds.map((e, i) => {
        const r  = (isArchiveMode && e.calculatedSalary) ? e.calculatedSalary : calcSalary(e);
        const bs = (isArchiveMode && e.baseSalary)       ? e.baseSalary       : e.salary;

        const gross = bs + (r.extra || 0) + (r.bonuses || 0) + (r.medical || 0) + (r.fridayPay || 0);

        return [
            i + 1,
            e.name,
            e.job,
            bs,
            Math.round(gross),
            r.insEmployee || 0,
            r.tax         || 0,
            r.martyrs     || 0,
            r.loans       || 0,
            r.monthlyLoanDeducted || 0,
            r.net,
            r.change || 0,
        ];
    });

    /* ── صف الإجمالي ── */
    const totals = [
        'الإجمالي', '', '',
        ds.reduce((s, e) => s + ((isArchiveMode && e.baseSalary) ? e.baseSalary : e.salary), 0),
        '', '', '', '', '', '',
        ds.reduce((s, e) => {
            const r = (isArchiveMode && e.calculatedSalary) ? e.calculatedSalary : calcSalary(e);
            return s + r.net;
        }, 0),
        '',
    ];

    /* ── صف التوقيع ── */
    const sig = [
        '', '', '', '', '', '', '', '', '', '', '', '',
    ];

    /* ── بناء CSV ── */
    const BOM  = '\uFEFF'; // لضمان ظهور العربية في Excel
    const sep  = ',';
    const nl   = '\r\n';

    const escape = val =>
        typeof val === 'string' && (val.includes(',') || val.includes('"') || val.includes('\n'))
            ? `"${val.replace(/"/g, '""')}"`
            : String(val);

    let csv = BOM;

    /* معلومات التقرير */
    csv += `PayMaster PRO 2026 - كشف رواتب شهر: ${monthLabel}${nl}`;
    csv += `تم التطوير بواسطة: م. محمد صبري | Generated by PayMaster PRO - Developed by Mohamed Sabry${nl}`;
    csv += `تاريخ التصدير: ${new Date().toLocaleString('ar-EG')}${nl}`;
    csv += nl;

    /* الرأس */
    csv += headers.map(escape).join(sep) + nl;

    /* البيانات */
    rows.forEach(row => {
        csv += row.map(escape).join(sep) + nl;
    });

    /* الإجمالي */
    csv += totals.map(escape).join(sep) + nl;

    /* ── تنزيل الملف ── */
    const now      = new Date();
    const fileName = `Payroll_Report_${now.getFullYear()}_${String(now.getMonth() + 1).padStart(2, '0')}.csv`;

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    toast(`تم تصدير الملف: ${fileName} ✅`);
}

/* ════════════════════════════════════════════
   عرض الأرشيف في نافذة منفصلة (للطباعة)
════════════════════════════════════════════ */

function viewArchiveWindow(date) {
    const arch = archives.find(a => a.date === date);
    if (!arch) return;

    const data = arch.data;
    let rows   = '';
    let tB     = 0;
    let tN     = 0;

    data.forEach((e, idx) => {
        const r  = e.calculatedSalary ? e.calculatedSalary : calcSalary(e);
        const bs = e.baseSalary       ? e.baseSalary       : e.salary;

        const h  = e.logs.filter(l => l.type === 'h').length;
        const g  = e.logs.filter(l => l.type === 'g').length;
        const rr = e.logs.filter(l => l.type === 'r').length;
        const m  = e.logs.filter(l => l.type === 'm').length;
        const v  = e.logs.filter(l => l.type === 'v').length;

        const totalDed = Math.round(
            (r.absenceDeduct  || r.absenceDays * (bs / (r.divisor || 30))) +
            (r.manualDeduct   || 0) +
            (r.lateDeduct     || 0) +
            (r.loans          || 0) +
            (r.insEmployee    || 0) +
            (r.tax            || 0) +
            (r.martyrs        || 0)
        );

        tB += bs;
        tN += r.net;

        rows += `
        <tr style="border-bottom:1px solid #f1f5f9;">
            <td style="padding:10px 8px;font-weight:900;color:#94a3b8;text-align:center;">${idx + 1}</td>
            <td style="padding:10px 8px;text-align:right;">
                <div style="font-weight:900;color:#1e293b;">${esc(e.name)}</div>
                <div style="font-size:11px;color:#3b82f6;">${esc(e.job)}</div>
            </td>
            <td style="padding:10px 8px;text-align:center;font-size:12px;">
                <span style="color:#10b981">ح:${h}</span>
                <span style="color:#ef4444">غ:${g}</span>
                <span style="color:#6366f1">ر:${rr}</span>
                <span style="color:#f59e0b">م:${m}</span>
                <span style="color:#7c3aed">ع:${v}</span>
            </td>
            <td style="padding:10px 8px;color:#3b82f6;font-weight:900;text-align:center;">${bs.toLocaleString()}</td>
            <td style="padding:10px 8px;color:#10b981;font-weight:900;text-align:center;">${r.extra > 0 ? '+' + Math.round(r.extra).toLocaleString() : '-'}</td>
            <td style="padding:10px 8px;color:#8b5cf6;font-weight:900;text-align:center;">${r.medical > 0 ? '+' + Math.round(r.medical).toLocaleString() : '-'}</td>
            <td style="padding:10px 8px;color:#f59e0b;font-weight:900;text-align:center;">${r.bonuses > 0 ? '+' + Math.round(r.bonuses).toLocaleString() : '-'}</td>
            <td style="padding:10px 8px;color:#ef4444;font-weight:900;text-align:center;">${totalDed > 0 ? '-' + totalDed.toLocaleString() : '-'}</td>
            <td style="padding:10px 8px;background:#f0fdf4;color:#059669;font-weight:900;font-size:15px;text-align:center;">${r.net.toLocaleString()}</td>
        </tr>`;
    });

    const auditRows = (arch.auditLog || []).map(l =>
        `<tr><td style="padding:4px 8px;color:#64748b;">${esc(l.timestamp)}</td><td style="padding:4px 8px;">${esc(l.action)}</td></tr>`
    ).join('');

    const auditSection = auditRows
        ? `<div style="margin-top:24px;">
               <div style="font-size:11px;font-weight:900;color:#94a3b8;border-bottom:1px solid #e2e8f0;padding-bottom:6px;margin-bottom:8px;">سجل التعديلات بعد الإغلاق</div>
               <table style="width:100%;border-collapse:collapse;font-size:11px;">
                   <tr style="background:#f8fafc;"><th style="padding:4px 8px;text-align:right">التاريخ</th><th style="padding:4px 8px;text-align:right">الإجراء</th></tr>
                   ${auditRows}
               </table>
           </div>`
        : '';

    const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8">
<title>أرشيف - ${date}</title>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;900&display=swap" rel="stylesheet">
<style>
* { box-sizing:border-box; }
body { font-family:'Cairo',sans-serif; background:#f1f5f9; margin:0; padding:20px; direction:rtl; }
.hdr { background:#0f172a; color:white; padding:18px 24px; border-radius:16px; margin-bottom:20px; display:flex; justify-content:space-between; align-items:center; }
.logo { font-size:20px; font-weight:900; }
.logo span { color:#fbbf24; }
.badge { background:#fbbf24; color:#0f172a; padding:3px 12px; border-radius:8px; font-size:11px; font-weight:900; }
.frozen-badge { background:#10b981; color:white; padding:2px 8px; border-radius:6px; font-size:10px; font-weight:900; margin-right:8px; }
table { width:100%; border-collapse:collapse; background:white; border-radius:16px; overflow:hidden; box-shadow:0 2px 8px rgba(0,0,0,.06); }
thead { background:#0f172a; color:#94a3b8; }
th { padding:10px 8px; font-size:10px; font-weight:900; text-transform:uppercase; }
.tot td { background:#0f172a; color:white; font-weight:900; padding:12px 8px; font-size:13px; text-align:center; }
.print-btn { background:#fbbf24; color:#0f172a; border:none; padding:8px 20px; border-radius:10px; font-family:'Cairo'; font-weight:900; cursor:pointer; margin-bottom:14px; font-size:13px; margin-left:8px; }
.pdf-btn { background:#3b82f6; color:white; border:none; padding:8px 20px; border-radius:10px; font-family:'Cairo'; font-weight:900; cursor:pointer; margin-bottom:14px; font-size:13px; }
@media print { .print-btn,.pdf-btn { display:none; } }
</style>
</head>
<body>
<div class="hdr">
    <div>
        <div class="logo">Pay<span>Master</span> PRO</div>
        <div style="font-size:11px;color:#94a3b8;margin-top:3px;">أرشيف شهر ${date} <span class="frozen-badge">🔒 مجمّد</span></div>
    </div>
    <span class="badge">${data.length} موظف</span>
</div>
<button class="print-btn" onclick="window.print()">🖨️ طباعة</button>
<table>
    <thead>
        <tr>
            <th>م</th><th style="text-align:right">الموظف</th><th>الحضور</th>
            <th>الأساسي</th><th>إضافي</th><th>علاج</th><th>مكافآت</th><th>خصومات</th><th>الصافي</th>
        </tr>
    </thead>
    <tbody>${rows}</tbody>
    <tfoot>
        <tr class="tot">
            <td colspan="3">الإجمالي (${data.length} موظف)</td>
            <td>${tB.toLocaleString()} ج</td>
            <td colspan="4"></td>
            <td>${tN.toLocaleString()} ج</td>
        </tr>
    </tfoot>
</table>
${auditSection}
<div style="text-align:center;margin-top:16px;font-size:10px;color:#94a3b8;border-top:1px solid #e2e8f0;padding-top:8px;">
    PayMaster PRO 2026 — تم التطوير والإنشاء بواسطة المهندس محمد صبري — ${new Date().toLocaleDateString('ar-EG')}
</div>
</body>
</html>`;

    const win = window.open('', '_blank', 'width=1100,height=750,scrollbars=yes');
    if (!win) {
        Swal.fire({
            icon: 'warning',
            title: '<span style="font-family:Cairo">تعذّر فتح النافذة</span>',
            html: '<span style="font-family:Cairo;font-size:14px;">يرجى السماح بالنوافذ المنبثقة في إعدادات المتصفح.</span>',
            confirmButtonText: 'حسناً',
        });
        return;
    }
    win.document.write(html);
    win.document.close();
}

/** حذف أرشيف ونقله للسلة */
function deleteArchive(i) {
    const real = archives.length - 1 - i;
    const rem  = archives.splice(real, 1)[0];
    if (rem) {
        trashArch.push(rem);
        save();
        updateArchiveUI();
        updateTrashUI();
        toast('نُقل للسلة 🗑️');
    }
}

/* ════════════════════════════════════════════
   سلة المهملات
════════════════════════════════════════════ */

function moveToTrash(id) {
    Swal.fire({
        title: 'نقل للسلة؟',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#f0a435',
        confirmButtonText: 'نقل',
        cancelButtonText: 'إلغاء',
    }).then(r => {
        if (r.isConfirmed) {
            const idx = emps.findIndex(e => e.id === id);
            if (idx !== -1) {
                trashEmps.push(emps.splice(idx, 1)[0]);
                save();
                render();
                toast('تم النقل 🗑️');
            }
        }
    });
}

function restoreEmp(i) {
    Swal.fire({
        title: 'استعادة الموظف؟',
        icon: 'question',
        showCancelButton: true,
        confirmButtonColor: '#10c98a',
        confirmButtonText: 'استعادة',
        cancelButtonText: 'إلغاء',
    }).then(r => {
        if (r.isConfirmed) {
            emps.push(trashEmps.splice(i, 1)[0]);
            emps.sort((a, b) => b.salary - a.salary);
            save();
            render();
            toast('تمت الاستعادة ✅');
        }
    });
}

function restoreArch(i) {
    Swal.fire({
        title: 'استعادة السجل؟',
        icon: 'question',
        showCancelButton: true,
        confirmButtonColor: '#3b7fd4',
        confirmButtonText: 'استعادة',
        cancelButtonText: 'إلغاء',
    }).then(r => {
        if (r.isConfirmed) {
            archives.push(trashArch.splice(i, 1)[0]);
            save();
            updateArchiveUI();
            updateTrashUI();
            toast('تمت الاستعادة ✅');
        }
    });
}

function finalDelEmp(i) {
    Swal.fire({
        title: '<span style="font-family:Cairo">⚠️ حذف نهائي؟</span>',
        html: '<span style="font-family:Cairo;font-size:14px;">لا يمكن التراجع عن هذا الإجراء.</span>',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#ef4444',
        confirmButtonText: 'حذف نهائي',
        cancelButtonText: 'إلغاء',
    }).then(r => {
        if (r.isConfirmed) {
            trashEmps.splice(i, 1);
            save();
            updateTrashUI();
            toast('تم الحذف النهائي 🗑️', 'info');
        }
    });
}

function finalDelArch(i) {
    Swal.fire({
        title: '<span style="font-family:Cairo">⚠️ حذف نهائي؟</span>',
        html: '<span style="font-family:Cairo;font-size:14px;">لا يمكن التراجع عن هذا الإجراء.</span>',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#ef4444',
        confirmButtonText: 'حذف نهائي',
        cancelButtonText: 'إلغاء',
    }).then(r => {
        if (r.isConfirmed) {
            trashArch.splice(i, 1);
            save();
            updateTrashUI();
            toast('تم الحذف النهائي 🗑️', 'info');
        }
    });
}

/* ════════════════════════════════════════════
   البحث
════════════════════════════════════════════ */

function searchEmployees() {
    const searchEl = getEl('searchInput');
    if (!searchEl) return;

    const term = searchEl.value.trim().toLowerCase();
    if (!term) { render(getDS()); return; }

    const source   = getDS();
    const filtered = source.filter(
        e => e.name.toLowerCase().includes(term) ||
             e.job.toLowerCase().includes(term)
    );
    render(filtered);
}
