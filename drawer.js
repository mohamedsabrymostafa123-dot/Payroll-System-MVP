/**
 * PayMaster PRO 2026 — drawer.js
 * إدارة درج تفاصيل الموظف وإعداداته
 *
 * [جديد] نظام إدارة الرواتب:
 *  - تعديل كامل (رقم جديد)
 *  - تعديل بالنسبة المئوية (زيادة / تقليص)
 *  - ارتباط ذكي بالتأمينات: يُحدَّث insuranceBase تلقائياً إذا كان مرتبطاً بالراتب
 *  - إعادة حساب فورية وحفظ في LocalStorage
 */

'use strict';

/* ════════ فتح وإغلاق الدرج ════════ */

/**
 * فتح درج تفاصيل الموظف
 * @param {number} id - معرّف الموظف
 */
function openDrawer(id) {
    activeId = id;
    const e  = getEmp(id);
    const s  = e.settings || {};

    /* بيانات العنوان */
    document.getElementById('dName').innerText = e.name;
    document.getElementById('dJob').innerText  = e.job;

    /* قاسم الراتب */
    const div = empDiv(e);
    document.getElementById('emp-div-26').className = `div-btn${div === 26 ? ' active-div' : ''}`;
    document.getElementById('emp-div-30').className = `div-btn${div === 30 ? ' active-div' : ''}`;

    /* الحقول الأساسية */
    document.getElementById('emp-hours').value        = empHrs(e);
    document.getElementById('emp-leave').value        = s.leaveBalance || 0;
    document.getElementById('emp-ins').checked        = !!s.insuranceEnabled;
    document.getElementById('emp-tax').checked        = !!s.taxEnabled;
    document.getElementById('emp-martyrs').checked    = !!s.martyrsEnabled;
    document.getElementById('emp-ins-base').value     = s.insuranceBase || e.salary;

    /* ── منظومة السلف الذكية: حقلان منفصلان ── */
    document.getElementById('emp-loan-balance').value = s.loanBalance      || 0;
    document.getElementById('emp-monthly-loan').value = s.monthlyLoanInput || 0;

    /* أيام الجمعة */
    const fridayOn = !!s.fridayWorkEnabled;
    document.getElementById('emp-friday').checked    = fridayOn;
    document.getElementById('emp-friday-days').value = s.fridayDaysCount || 0;
    document.getElementById('fridayDaysBox').classList.toggle('hidden', !fridayOn);

    /* [جديد] حقل إدارة الراتب */
    document.getElementById('salary-new-val').value  = '';
    document.getElementById('salary-pct-val').value  = '';
    document.getElementById('salary-current-display').innerText =
        `الراتب الحالي: ${e.salary.toLocaleString()} ج.م`;

    refreshDrawerCalc();
    document.getElementById('drawerOverlay').classList.remove('hidden');
    switchTab('actions');
}

/** إغلاق الدرج */
function closeDrawer() {
    document.getElementById('drawerOverlay').classList.add('hidden');
}

/**
 * إغلاق الدرج عند الضغط على الخلفية
 * @param {MouseEvent} e
 */
function handleOverlayClick(e) {
    if (e.target.id === 'drawerOverlay') closeDrawer();
}

/* ════════ تحديث حسابات الدرج ════════ */

/** إعادة حساب وعرض الراتب في الدرج */
function refreshDrawerCalc() {
    const e = getEmp();
    if (!e) return;

    const { net, change, insEmployee, insCompany, tax, martyrs,
            monthlyLoan, loanBalance } = calcSalary(e);
    const s = e.settings || {};

    /* الصافي */
    document.getElementById('dNet').innerHTML =
        `${net.toLocaleString()} <span class="net-unit">ج.م</span>`;

    /* الفكة */
    const chEl = document.getElementById('dChange');
    if (change > 0) {
        chEl.innerText = `فكة ترحل: ${change} ج.م`;
        chEl.classList.remove('hidden');
    } else {
        chEl.classList.add('hidden');
    }

    /* ملخص الحضور */
    document.getElementById('stat-h').innerText = e.logs.filter(l => l.type === 'h').length;
    document.getElementById('stat-g').innerText = e.logs.filter(l => l.type === 'g').length;
    document.getElementById('stat-r').innerText = e.logs.filter(l => l.type === 'r').length;
    document.getElementById('stat-m').innerText = e.logs.filter(l => l.type === 'm').length;
    document.getElementById('stat-v').innerText = e.logs.filter(l => l.type === 'v').length;

    /* قيم التأمين والضريبة */
    document.getElementById('emp-ins-val').innerText =
        insEmployee > 0 ? `${insEmployee.toLocaleString()} ج شهرياً` : '';
    document.getElementById('emp-tax-val').innerText =
        tax > 0 ? `${tax.toLocaleString()} ج شهرياً` : '';

    /* ── حالة السلفة الذكية ── */
    const loanStatusEl = document.getElementById('loan-status-display');
    if (loanStatusEl) {
        if (loanBalance > 0) {
            const remaining = Math.max(0, loanBalance - monthlyLoan);
            loanStatusEl.innerHTML =
                `<span style="color:var(--accent-amber)">المتبقي بعد هذا الشهر: <b>${remaining.toLocaleString()} ج.م</b></span>` +
                (monthlyLoan > 0
                    ? ` — <span style="color:var(--accent-rose)">سيُخصم: ${monthlyLoan.toLocaleString()} ج.م</span>`
                    : '');
            loanStatusEl.classList.remove('hidden');
        } else {
            loanStatusEl.innerHTML = '<span style="color:var(--accent-emerald)">✓ السلفة منتهية — لا يوجد خصم</span>';
            loanStatusEl.classList.remove('hidden');
        }
    }

    /* تفاصيل الاستقطاعات */
    const hasD = s.insuranceEnabled || s.taxEnabled || s.martyrsEnabled;
    document.getElementById('deductionDetails').classList.toggle('hidden', !hasD);

    if (hasD) {
        document.getElementById('d-ins-emp').innerText  = `${insEmployee.toLocaleString()} ج`;
        document.getElementById('d-ins-comp').innerText = `${insCompany.toLocaleString()} ج`;
        document.getElementById('d-tax').innerText      = `${tax.toLocaleString()} ج`;
        document.getElementById('d-martyrs').innerText  = `${martyrs.toLocaleString()} ج`;
    }

    /* [جديد] تحديث عرض الراتب الحالي في قسم الإدارة */
    const salDisplay = document.getElementById('salary-current-display');
    if (salDisplay) {
        salDisplay.innerText = `الراتب الحالي: ${e.salary.toLocaleString()} ج.م`;
    }
}

/* ════════ إعدادات الموظف ════════ */

/** إظهار/إخفاء لوحة إعدادات الموظف */
function toggleEmpSettings() {
    const p = document.getElementById('empSettingsPanel');
    const b = document.getElementById('empSettingsToggleBtn');
    const hidden = p.classList.toggle('hidden');
    b.innerText = hidden ? 'إظهار ▼' : 'إخفاء ▲';
}

/**
 * تغيير قاسم الراتب
 * @param {26|30} val
 */
function setEmpDivisor(val) {
    const e = getEmp();
    if (!e) return;
    if (!e.settings) e.settings = {};
    e.settings.divisor = val;

    document.getElementById('emp-div-26').className = `div-btn${val === 26 ? ' active-div' : ''}`;
    document.getElementById('emp-div-30').className = `div-btn${val === 30 ? ' active-div' : ''}`;

    refreshDrawerCalc();
    render(getDS());
}

/** حفظ إعدادات الموظف عند تغيير أي قيمة */
function saveEmpSettings() {
    const e = getEmp();
    if (!e) return;

    const prev = e.settings || {};

    /* التحقق من حدود التأمينات */
    let insBase = parseFloat(document.getElementById('emp-ins-base').value) || e.salary;
    insBase     = Math.min(Math.max(insBase, 1850), 15700);
    document.getElementById('emp-ins-base').value = insBase;

    const fridayOn   = document.getElementById('emp-friday').checked;
    const fridayDays = parseInt(document.getElementById('emp-friday-days').value) || 0;

    /* ── قراءة حقلَي السلفة الذكية ──
     * loanBalance      : إجمالي السلفة المتبقية (يدوي من المستخدم)
     * monthlyLoanInput : القسط الشهري المحدد
     * كلاهما لا يقل عن صفر
     */
    const loanBalance      = Math.max(0, parseFloat(document.getElementById('emp-loan-balance').value) || 0);
    const monthlyLoanInput = Math.max(0, parseFloat(document.getElementById('emp-monthly-loan').value)  || 0);

    e.settings = {
        ...prev,
        dailyHours:        parseInt(document.getElementById('emp-hours').value) || 8,
        leaveBalance:      parseInt(document.getElementById('emp-leave').value) || 0,
        insuranceEnabled:  document.getElementById('emp-ins').checked,
        taxEnabled:        document.getElementById('emp-tax').checked,
        martyrsEnabled:    document.getElementById('emp-martyrs').checked,
        insuranceBase:     insBase,
        fridayWorkEnabled: fridayOn,
        fridayDaysCount:   fridayDays,
        /* السلفة الذكية */
        loanBalance,
        monthlyLoanInput,
    };

    refreshDrawerCalc();
    render(getDS());
}

/** إظهار/إخفاء حقل أيام الجمعة بناءً على التبديل */
function toggleFridayInput() {
    const checked = document.getElementById('emp-friday').checked;
    document.getElementById('fridayDaysBox').classList.toggle('hidden', !checked);
}

/* ════════════════════════════════════════════
   [جديد] نظام إدارة الرواتب
════════════════════════════════════════════ */

/**
 * تطبيق تعديل الراتب الكامل (رقم جديد)
 */
function applySalaryDirect() {
    const e = getEmp();
    if (!e) return;

    const newValEl = document.getElementById('salary-new-val');
    const newSal   = parseFloat(newValEl.value);

    if (isNaN(newSal) || newSal <= 0) {
        toast('أدخل راتباً صحيحاً أكبر من صفر', 'warning');
        return;
    }

    const oldSal = e.salary;

    Swal.fire({
        title: '<span style="font-family:Cairo">تأكيد تعديل الراتب</span>',
        html: `<span style="font-family:Cairo;font-size:14px;">
                   تغيير راتب <b>${esc(e.name)}</b> من
                   <b style="color:#ef4444">${oldSal.toLocaleString()} ج.م</b> إلى
                   <b style="color:#10b981">${newSal.toLocaleString()} ج.م</b>
               </span>`,
        icon: 'question',
        showCancelButton: true,
        confirmButtonColor: '#10b981',
        confirmButtonText: 'تأكيد',
        cancelButtonText: 'إلغاء',
    }).then(r => {
        if (!r.isConfirmed) return;

        e.salary = newSal;

        /* [جديد] ارتباط ذكي بالتأمينات:
         * إذا كان insuranceBase مساوياً للراتب القديم (أي لم يُعدَّل يدوياً)
         * → نُحدِّثه تلقائياً ليتماشى مع الراتب الجديد مع الحفاظ على الحدود القانونية
         */
        if (e.settings) {
            const prevInsBase = e.settings.insuranceBase || oldSal;
            if (Math.abs(prevInsBase - oldSal) < 1) {
                // مرتبط تلقائياً → نُحدِّث
                e.settings.insuranceBase = Math.min(Math.max(newSal, 1850), 15700);
                document.getElementById('emp-ins-base').value = e.settings.insuranceBase;
            }
        }

        newValEl.value = '';
        save();
        refreshDrawerCalc();
        render(getDS());
        toast(`تم تحديث الراتب إلى ${newSal.toLocaleString()} ج.م ✅`);
    });
}

/**
 * تطبيق تعديل الراتب بالنسبة المئوية
 */
function applySalaryPercent() {
    const e = getEmp();
    if (!e) return;

    const pctEl  = document.getElementById('salary-pct-val');
    const pct    = parseFloat(pctEl.value);
    const modeEl = document.getElementById('salary-pct-mode');
    const mode   = modeEl ? modeEl.value : 'increase'; // 'increase' | 'decrease'

    if (isNaN(pct) || pct <= 0) {
        toast('أدخل نسبة مئوية صحيحة أكبر من صفر', 'warning');
        return;
    }

    if (pct >= 100 && mode === 'decrease') {
        toast('لا يمكن خصم 100% أو أكثر من الراتب', 'warning');
        return;
    }

    const oldSal  = e.salary;
    const factor  = mode === 'increase' ? (1 + pct / 100) : (1 - pct / 100);
    const newSal  = Math.round(oldSal * factor);
    const sign    = mode === 'increase' ? '+' : '-';
    const color   = mode === 'increase' ? '#10b981' : '#ef4444';

    Swal.fire({
        title: '<span style="font-family:Cairo">تأكيد تعديل الراتب</span>',
        html: `<span style="font-family:Cairo;font-size:14px;">
                   <b>${esc(e.name)}</b><br>
                   ${oldSal.toLocaleString()} ج.م
                   <b style="color:${color}">${sign}${pct}%</b> →
                   <b style="color:#10b981">${newSal.toLocaleString()} ج.م</b>
               </span>`,
        icon: 'question',
        showCancelButton: true,
        confirmButtonColor: '#10b981',
        confirmButtonText: 'تأكيد',
        cancelButtonText: 'إلغاء',
    }).then(r => {
        if (!r.isConfirmed) return;

        e.salary = newSal;

        /* ارتباط ذكي بالتأمينات */
        if (e.settings) {
            const prevInsBase = e.settings.insuranceBase || oldSal;
            if (Math.abs(prevInsBase - oldSal) < 1) {
                e.settings.insuranceBase = Math.min(Math.max(newSal, 1850), 15700);
                document.getElementById('emp-ins-base').value = e.settings.insuranceBase;
            }
        }

        pctEl.value = '';
        save();
        refreshDrawerCalc();
        render(getDS());
        toast(`تم تحديث الراتب ${sign}${pct}% → ${newSal.toLocaleString()} ج.م ✅`);
    });
}

/* ════════ التبويبات ════════ */

/**
 * التبديل بين تبويبات الدرج
 * @param {'actions'|'medical'|'history'} t
 */
function switchTab(t) {
    ['actions', 'medical', 'history'].forEach(tab => {
        const el  = document.getElementById('tab-' + tab);
        const btn = document.getElementById('btn-' + tab);

        el.style.display = (tab === t) ? 'flex' : 'none';

        if (tab === t) btn.classList.add('active');
        else           btn.classList.remove('active');
    });

    if (t === 'history') renderHistoryItems();
    if (t === 'medical') renderMedicalLogs();
}

/* ════════ السجل التاريخي ════════ */

/**
 * تصفية السجل حسب النوع
 * @param {string} f - نوع الفلتر
 */
function filterHistory(f) {
    currentFilter = f;
    document.querySelectorAll('.fbtn').forEach(b => b.classList.remove('active'));
    const t = document.getElementById('f-' + f);
    if (t) t.classList.add('active');
    renderHistoryItems();
}

/** رسم عناصر السجل في القائمة */
function renderHistoryItems() {
    const e = getEmp();
    if (!e) return;

    const filterMap = {
        all:     l => true,
        h:       l => l.type === 'h',
        g:       l => l.type === 'g',
        r:       l => l.type === 'r',
        m:       l => l.type === 'm',
        v:       l => l.type === 'v',
        medical: l => l.type === 'medical',
        extra:   l => l.type === 'extra',
        late:    l => l.type === 'late',
        bonus:   l => ['bonus', 'loan'].includes(l.type),
        deduct:  l => l.type === 'deduct',
    };

    const fn   = filterMap[currentFilter] || filterMap.all;
    const logs = [...(e.logs || [])].filter(fn).reverse();

    const colorMap = {
        h: 'neu', g: 'exp', r: 'neu', m: 'neu', v: 'neu',
        medical: 'med', extra: 'inc', late: 'exp',
        bonus: 'inc', loan: 'exp', deduct: 'exp',
    };

    const iconMap = {
        h: '✅', g: '❌', r: '📅', m: '🤒', v: '🎉',
        medical: '🏥', extra: '⏰', late: '🕐',
        bonus: '💰', loan: '💳', deduct: '⚠️',
    };

    /* [جديد] حساب إجمالي الخصومات المالية لفلتر الغياب والخصومات */
    let totalCash = 0;
    let showTotal = false;

    if (['g', 'deduct', 'late'].includes(currentFilter)) {
        showTotal = true;
        totalCash = logs.reduce((acc, l) => acc + (l.cashVal || 0), 0);
    }

    const container = document.getElementById('logContainer');

    if (logs.length === 0) {
        container.innerHTML = '<p style="text-align:center;padding:24px 0;color:var(--text-muted);font-size:13px">السجل فارغ</p>';
        return;
    }

    const totalBar = showTotal && totalCash > 0
        ? `<div style="background:rgba(240,71,106,.08);border:1px solid rgba(240,71,106,.2);border-radius:8px;padding:8px 12px;text-align:center;font-size:12px;font-weight:900;color:var(--accent-rose);margin-bottom:6px;">
               إجمالي الخصم المالي: ${Math.round(totalCash).toLocaleString()} ج.م
           </div>`
        : '';

    container.innerHTML = totalBar + logs.map(l => `
        <div class="lcard ${colorMap[l.type] || 'neu'}">
            <button onclick="deleteLog(${l.logId})"
                    style="position:absolute;top:6px;left:8px;background:none;border:none;color:var(--text-muted);cursor:pointer;font-size:11px;transition:.2s"
                    onmouseover="this.style.color='var(--accent-rose)'"
                    onmouseout="this.style.color='var(--text-muted)'">
                <i class="fas fa-trash"></i>
            </button>
            <div style="font-weight:900;font-size:12px;color:var(--text-primary);padding-right:2px">
                ${iconMap[l.type] || ''} ${esc(l.note)}
            </div>
            <div style="font-size:10px;color:var(--text-muted);margin-top:3px">
                ${esc(l.dayName || '')} ${esc(l.date)}${l.admin ? ' · ' + esc(l.admin) : ''}
            </div>
        </div>
    `).join('');
}

/** رسم الفواتير الطبية في تبويب "مرضي/طبي" */
function renderMedicalLogs() {
    const e = getEmp();
    if (!e) return;

    const logs = [...(e.logs || []).filter(l => l.type === 'medical')].reverse();
    const container = document.getElementById('medicalLogs');

    if (logs.length === 0) {
        container.innerHTML = '<p style="text-align:center;padding:16px 0;color:var(--text-muted);font-size:13px">لا توجد فواتير طبية</p>';
        return;
    }

    container.innerHTML = logs.map(l => `
        <div class="lcard med">
            <button onclick="deleteLog(${l.logId})"
                    style="position:absolute;top:6px;left:8px;background:none;border:none;color:var(--text-muted);cursor:pointer;font-size:11px;transition:.2s"
                    onmouseover="this.style.color='var(--accent-rose)'"
                    onmouseout="this.style.color='var(--text-muted)'">
                <i class="fas fa-trash"></i>
            </button>
            <div style="font-weight:900;font-size:12px;color:var(--text-primary)">
                🏥 ${esc(l.note)}
            </div>
            <div style="font-size:10px;color:var(--text-muted);margin-top:3px">
                ${esc(l.dayName || '')} ${esc(l.date)}
            </div>
        </div>
    `).join('');
}

/* ════════ معاينة الإضافي والتأخير ════════ */

/** إعداد أحداث معاينة الساعات الإضافية */
function setupPreviewListeners() {
    document.getElementById('extraHours').addEventListener('input', function () {
        if (!activeId) return;
        const hrs = parseFloat(this.value);
        const p   = document.getElementById('otPreview');
        if (!hrs) { p.classList.add('hidden'); return; }
        const cash = Math.round(hrs * hourRate(getEmp()) * parseFloat(document.getElementById('otType').value));
        p.textContent = `= ${cash.toLocaleString()} ج.م`;
        p.classList.remove('hidden');
    });

    document.getElementById('otType').addEventListener('change', () => {
        document.getElementById('extraHours').dispatchEvent(new Event('input'));
    });

    document.getElementById('lateMinutes').addEventListener('input', function () {
        if (!activeId) return;
        const mins = parseFloat(this.value);
        const p    = document.getElementById('latePreview');
        if (!mins) { p.classList.add('hidden'); return; }
        const cash = Math.round((mins / 60) * hourRate(getEmp()));
        p.textContent = `= ${cash.toLocaleString()} ج.م خصم`;
        p.classList.remove('hidden');
    });
}