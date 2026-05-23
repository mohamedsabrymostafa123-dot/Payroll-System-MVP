/**
 * PayMaster PRO 2026 — render.js
 * رسم واجهة المستخدم وتحديث العناصر
 */

'use strict';

/* ════════ مساعدات ════════ */

/** إشعار Toast خفيف */
const toast = (msg, icon = 'success') =>
    Swal.fire({
        toast: true,
        position: 'bottom-start',
        showConfirmButton: false,
        timer: 2500,
        icon,
        title: msg,
        background: '#0d1520',
        color: '#e8f0fb',
    });

/** تأمين HTML ضد XSS */
function esc(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

/* ════════ الجدول الرئيسي ════════ */

/**
 * رسم جدول الموظفين وتحديث الإحصائيات
 * @param {Array|null} ds - مصدر البيانات (يستخدم emps افتراضياً)
 */
function render(ds = null) {
    if (!ds) ds = emps;

    const body       = document.getElementById('tableBody');
    body.innerHTML   = '';

    let tB = 0, tD = 0, tN = 0;
    const chosenDate = getLogDate();

    ds.forEach((e, idx) => {
        const { net } = calcSalary(e);
        tB += e.salary;
        tD += (e.salary - net);
        tN += net;

        /* حالة اليوم المختار */
        const tl = e.logs.find(
            l => l.date === chosenDate && ['h', 'g', 'm', 'r', 'v'].includes(l.type)
        );
        const tt = tl ? tl.type : null;

        const safeName = esc(e.name);
        const safeJob  = esc(e.job);

        const trashBtn = !isArchiveMode
            ? `<button onclick="moveToTrash(${e.id})"
                       style="background:none;border:none;color:var(--text-muted);cursor:pointer;padding:4px;transition:.2s"
                       onmouseover="this.style.color='var(--accent-rose)'"
                       onmouseout="this.style.color='var(--text-muted)'">
                   <i class="fas fa-trash-alt" style="font-size:11px"></i>
               </button>`
            : '';

        body.innerHTML += `
        <tr>
            <td style="text-align:center;color:var(--text-muted);font-size:12px">${idx + 1}</td>
            <td style="text-align:right">
                <div style="font-weight:900;color:var(--text-primary)">${safeName}</div>
                <div style="color:var(--accent-blue);font-size:11px;font-weight:700">${safeJob}</div>
            </td>
            <td>
                <div style="display:flex;gap:4px;justify-content:center;flex-wrap:wrap">
                    <button onclick="quickLog(${e.id},'h')" class="qbtn h">حضور</button>
                    <button onclick="quickLog(${e.id},'g')" class="qbtn g">غياب</button>
                    <button onclick="quickLog(${e.id},'r')" class="qbtn r">رسمي</button>
                    <button onclick="quickLog(${e.id},'m')" class="qbtn m">مرضي</button>
                    <button onclick="quickLog(${e.id},'v')" class="qbtn v">عيد/رسمية</button>
                    <button onclick="clearDayLog(${e.id})" class="qbtn clr">مسح</button>
                </div>
            </td>
            <td>
                <div style="display:flex;gap:4px;justify-content:center">
                    <div class="att-box ${tt === 'h' ? 'active-h' : ''}">ح</div>
                    <div class="att-box ${tt === 'g' ? 'active-g' : ''}">غ</div>
                    <div class="att-box ${tt === 'r' ? 'active-r' : ''}">ر</div>
                    <div class="att-box ${tt === 'm' ? 'active-m' : ''}">م</div>
                    <div class="att-box ${tt === 'v' ? 'active-v' : ''}">ع</div>
                </div>
            </td>
            <td>
                <div style="display:flex;align-items:center;gap:5px;justify-content:center">
                    <button onclick="openDrawer(${e.id})" class="manage-btn">إدارة</button>
                    ${trashBtn}
                </div>
            </td>
        </tr>`;
    });

    document.getElementById('totalSalary').innerText     = tB.toLocaleString();
    document.getElementById('totalDeductions').innerText = Math.round(tD).toLocaleString();
    document.getElementById('totalNet').innerText        = tN.toLocaleString();

    updateArchiveUI();
    updateTrashUI();

    if (!isArchiveMode) save();
}

/* ════════ قائمة الأرشيف ════════ */

/** تحديث قائمة الأرشيف في واجهة المستخدم */
function updateArchiveUI() {
    const list = document.getElementById('archiveList');
    if (!list) return;

    if (archives.length === 0) {
        list.innerHTML = '<p style="text-align:center;color:var(--text-muted);font-size:10px;margin-top:14px">الأرشيف فارغ</p>';
        return;
    }

    list.innerHTML = [...archives].reverse().map((a, i) => `
        <div class="archive-item">
            <div style="display:flex;align-items:center;gap:6px">
                <button onclick="deleteArchive(${i})"
                        style="background:none;border:none;color:var(--text-muted);cursor:pointer;font-size:11px;padding:2px"
                        onmouseover="this.style.color='var(--accent-rose)'"
                        onmouseout="this.style.color='var(--text-muted)'">
                    <i class="fas fa-times"></i>
                </button>
                <span class="archive-item-name">${esc(a.date)}</span>
                ${(a.auditLog && a.auditLog.length > 0)
                    ? `<span style="font-size:9px;background:rgba(245,158,11,.15);color:#f59e0b;padding:1px 5px;border-radius:4px;font-weight:900">${a.auditLog.length} تعديل</span>`
                    : ''}
            </div>
            <div style="display:flex;gap:4px">
                <button onclick="viewArchiveWindow('${esc(a.date)}')"
                        style="background:none;border:1px solid rgba(148,163,184,.2);color:var(--text-muted);padding:3px 8px;border-radius:6px;cursor:pointer;font-size:10px;font-family:'Cairo',sans-serif"
                        title="فتح في نافذة للطباعة">
                    <i class="fas fa-print"></i>
                </button>
                <button onclick="viewArchive('${esc(a.date)}')" class="arc-open-btn" title="فتح في وضع Time Machine">
                    🕐 فتح
                </button>
            </div>
        </div>
    `).join('');
}

/* ════════ سلة المهملات ════════ */

/** تحديث سلة المهملات في واجهة المستخدم */
function updateTrashUI() {
    const list = document.getElementById('trashList');
    if (!list) return;

    let html = '';

    trashEmps.forEach((e, i) => {
        html += `
        <div class="trash-item">
            <span style="font-size:10px;font-weight:700;color:var(--text-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
                ${esc(e.name)}
            </span>
            <div style="display:flex;gap:4px">
                <button onclick="restoreEmp(${i})"
                        style="background:none;border:none;color:var(--accent-emerald);cursor:pointer;font-size:11px;padding:2px">
                    <i class="fas fa-undo"></i>
                </button>
                <button onclick="finalDelEmp(${i})"
                        style="background:none;border:none;color:var(--accent-rose);cursor:pointer;font-size:11px;padding:2px">
                    <i class="fas fa-trash"></i>
                </button>
            </div>
        </div>`;
    });

    trashArch.forEach((a, i) => {
        html += `
        <div class="trash-item" style="border-color:rgba(100,116,139,.2)">
            <span style="font-size:9px;font-weight:700;color:var(--text-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
                ${esc(a.date)}
            </span>
            <div style="display:flex;gap:4px">
                <button onclick="restoreArch(${i})"
                        style="background:none;border:none;color:var(--accent-blue);cursor:pointer;font-size:11px;padding:2px">
                    <i class="fas fa-undo"></i>
                </button>
                <button onclick="finalDelArch(${i})"
                        style="background:none;border:none;color:var(--accent-rose);cursor:pointer;font-size:11px;padding:2px">
                    <i class="fas fa-trash"></i>
                </button>
            </div>
        </div>`;
    });

    list.innerHTML = html || '<p style="text-align:center;color:rgba(240,71,106,.3);font-size:10px;margin-top:14px">السلة فارغة</p>';
}

/* ════════ تفاصيل الإحصائيات (popup) ════════ */

/**
 * عرض تفاصيل الإحصائية عند الضغط على البطاقة العلوية
 * @param {'salary'|'deductions'|'net'} type
 */
function showStatDetail(type) {
    const ds  = getDS();
    let html  = '<div style="font-family:Cairo;text-align:right;font-size:13px;max-height:400px;overflow-y:auto;">';
    let total = 0;

    ds.forEach(e => {
        const r   = calcSalary(e);
        let val   = 0;
        let color = '';

        if (type === 'salary')     { val = e.salary;          color = '#3b7fd4'; }
        if (type === 'deductions') { val = e.salary - r.net;  color = '#f0476a'; }
        if (type === 'net')        { val = r.net;              color = '#10c98a'; }

        total += val;
        html  += `
        <div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid rgba(255,255,255,.05);">
            <span style="font-weight:900;color:#e8f0fb">
                ${esc(e.name)} <small style="color:#7a96b8;font-weight:400">${esc(e.job)}</small>
            </span>
            <span style="color:${color};font-weight:900">${Math.round(val).toLocaleString()} ج.م</span>
        </div>`;
    });

    const titles = {
        salary:     'إجمالي الأساسي',
        deductions: 'إجمالي الخصومات',
        net:        'إجمالي الصافي',
    };

    html += `
    <div style="display:flex;justify-content:space-between;padding:10px 0;font-weight:900;font-size:15px;
                border-top:2px solid #3b7fd4;margin-top:4px;color:#e8f0fb">
        <span>الإجمالي</span>
        <span>${Math.round(total).toLocaleString()} ج.م</span>
    </div></div>`;

    Swal.fire({
        title: `<span style="font-family:Cairo;color:#e8f0fb">${titles[type]}</span>`,
        html,
        showConfirmButton: false,
        showCloseButton: true,
        width: 500,
    });
}