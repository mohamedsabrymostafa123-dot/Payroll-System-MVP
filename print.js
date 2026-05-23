/**
 * PayMaster PRO 2026 — print.js
 * طباعة كشوف الرواتب الفردية والإجمالية
 *
 * [v2 — تحديثات المتطلبات الستة]
 *  4. [جديد] printEmployee: زر طباعة + زر تحميل PDF مباشر (html2pdf.js)
 *  4. [جديد] printAllSalaries: نفس الدعم
 *  6. [جديد] توقيع م. محمد صبري في كل المخرجات
 */

'use strict';

/* ════════════════════════════════════════════
   مساعد: إنشاء نافذة آمنة مع دعم HTML2PDF
════════════════════════════════════════════ */

/**
 * يفتح نافذة طباعة مع زرَّي طباعة وتحميل PDF
 * @param {string} html     - محتوى HTML الكامل (بدون DOCTYPE)
 * @param {string} title    - عنوان النافذة
 * @param {string} fileName - اسم ملف الـ PDF
 */
function _openPrintWindow(html, title, fileName) {
    const win = window.open('', '_blank', 'width=800,height=700,scrollbars=yes');
    if (!win) {
        Swal.fire({
            icon: 'warning',
            title: '<span style="font-family:Cairo">تعذّر فتح النافذة</span>',
            html: '<span style="font-family:Cairo;font-size:14px;">يرجى السماح بالنوافذ المنبثقة في إعدادات المتصفح.</span>',
            confirmButtonText: 'حسناً',
        });
        return;
    }

    const fullHtml = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8">
<title>${title}</title>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;900&display=swap" rel="stylesheet">
<script src="https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js"><\/script>
<style>
body { font-family:'Cairo',sans-serif; padding:28px; color:#1e293b; direction:rtl; max-width:760px; margin:0 auto; }
.action-bar { display:flex; gap:8px; margin-bottom:16px; }
.btn-print { background:#fbbf24; color:#0f172a; border:none; padding:8px 20px; border-radius:10px; font-family:'Cairo'; font-weight:900; cursor:pointer; font-size:12px; }
.btn-pdf   { background:#3b82f6; color:white;  border:none; padding:8px 20px; border-radius:10px; font-family:'Cairo'; font-weight:900; cursor:pointer; font-size:12px; }
@media print { .action-bar { display:none; } }
</style>
</head>
<body>
<div class="action-bar">
    <button class="btn-print" onclick="window.print()">🖨️ طباعة</button>
    <button class="btn-pdf"   onclick="downloadPDF()">⬇️ تحميل PDF</button>
</div>
<div id="printContent">
${html}
</div>
<script>
function downloadPDF() {
    const el  = document.getElementById('printContent');
    const opt = {
        margin:       [10, 10, 10, 10],
        filename:     '${fileName.replace(/'/g, "\\'")}',
        image:        { type: 'jpeg', quality: 0.98 },
        html2canvas:  { scale: 2, useCORS: true, logging: false },
        jsPDF:        { unit: 'mm', format: 'a4', orientation: 'portrait' },
        pagebreak:    { mode: ['avoid-all', 'css', 'legacy'] },
    };
    html2pdf().set(opt).from(el).save();
}
<\/script>
</body>
</html>`;

    win.document.write(fullHtml);
    win.document.close();
}

/* ════════════════════════════════════════════
   طباعة / PDF راتب موظف واحد
════════════════════════════════════════════ */

function printEmployee() {
    const e  = getEmp();
    const r  = (isArchiveMode && e.calculatedSalary) ? e.calculatedSalary : calcSalary(e);
    const bs = (isArchiveMode && e.baseSalary)        ? e.baseSalary       : e.salary;

    const h  = e.logs.filter(l => l.type === 'h').length;
    const g  = e.logs.filter(l => l.type === 'g').length;
    const rr = e.logs.filter(l => l.type === 'r').length;
    const m  = e.logs.filter(l => l.type === 'm').length;
    const v  = e.logs.filter(l => l.type === 'v').length;
    const mn = new Date().toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' });

    const row = (lbl, val, color, prefix = '') =>
        val
            ? `<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #f8fafc;font-size:13px;">
                   <span>${lbl}</span>
                   <span style="color:${color};font-weight:900;">${prefix}${Math.round(val).toLocaleString()} ج.م</span>
               </div>`
            : '';

    const absenceAmount = r.absenceDeduct != null
        ? r.absenceDeduct
        : g * (bs / (r.divisor || 30));

    const content = `
<div style="text-align:center;border-bottom:3px solid #0f172a;padding-bottom:14px;margin-bottom:18px;">
    <div style="font-size:20px;font-weight:900;">Pay<span style="color:#f59e0b">Master</span> PRO 2026</div>
    <div style="color:#64748b;font-size:12px;">كشف راتب — ${mn}</div>
    <div style="font-size:15px;font-weight:900;margin-top:6px;">${esc(e.name)} — ${esc(e.job)}</div>
</div>

${isArchiveMode && e.calculatedSalary
    ? '<div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:6px 12px;font-size:10px;color:#166534;text-align:center;margin-bottom:12px;">🔒 بيانات مجمّدة — الأرقام ثابتة كما تم إغلاق الشهر</div>'
    : ''}

<div style="margin-bottom:14px;">
    <div style="font-size:10px;font-weight:900;color:#94a3b8;border-bottom:1px solid #e2e8f0;padding-bottom:4px;margin-bottom:8px;">الحضور والغياب</div>
    <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:8px;text-align:center;">
        <div style="border:1px solid #e2e8f0;border-radius:8px;padding:8px;"><div style="font-size:20px;font-weight:900;color:#10b981">${h}</div><div style="font-size:11px">حضور</div></div>
        <div style="border:1px solid #e2e8f0;border-radius:8px;padding:8px;"><div style="font-size:20px;font-weight:900;color:#ef4444">${g}</div><div style="font-size:11px">غياب</div></div>
        <div style="border:1px solid #e2e8f0;border-radius:8px;padding:8px;"><div style="font-size:20px;font-weight:900;color:#6366f1">${rr}</div><div style="font-size:11px">رسمي</div></div>
        <div style="border:1px solid #e2e8f0;border-radius:8px;padding:8px;"><div style="font-size:20px;font-weight:900;color:#f59e0b">${m}</div><div style="font-size:11px">مرضي</div></div>
        <div style="border:1px solid #e2e8f0;border-radius:8px;padding:8px;"><div style="font-size:20px;font-weight:900;color:#7c3aed">${v}</div><div style="font-size:11px">عيد/رسمي</div></div>
    </div>
</div>

<div style="margin-bottom:14px;">
    <div style="font-size:10px;font-weight:900;color:#94a3b8;border-bottom:1px solid #e2e8f0;padding-bottom:4px;margin-bottom:8px;">الاستحقاقات</div>
    ${row('الراتب الأساسي', bs, '#3b82f6')}
    ${row('ساعات إضافية', r.extra, '#10b981', '+ ')}
    ${row('مكافآت', r.bonuses, '#10b981', '+ ')}
    ${row('مصاريف علاج', r.medical, '#8b5cf6', '+ ')}
    ${r.fridayPay > 0 ? row('أيام جمعة المشغولة', r.fridayPay, '#7c3aed', '+ ') : ''}
</div>

<div style="margin-bottom:14px;">
    <div style="font-size:10px;font-weight:900;color:#94a3b8;border-bottom:1px solid #e2e8f0;padding-bottom:4px;margin-bottom:8px;">الخصومات</div>
    ${absenceAmount > 0 ? row(`غياب (${g} أيام)`, absenceAmount, '#ef4444', '- ') : ''}
    ${row('جزاءات وخصومات', r.manualDeduct, '#ef4444', '- ')}
    ${row('تأخيرات', r.lateDeduct, '#ef4444', '- ')}
    ${row('سلف فورية', r.loans, '#ef4444', '- ')}
    ${r.monthlyLoanDeducted > 0 ? row('خصم قسط السلفة الشهري', r.monthlyLoanDeducted, '#ef4444', '- ') : ''}
    ${row('تأمينات اجتماعية (14%)', r.insEmployee, '#ef4444', '- ')}
    ${row('ضريبة كسب العمل', r.tax, '#f97316', '- ')}
    ${row('صندوق الشهداء', r.martyrs, '#64748b', '- ')}
    ${r.insCompany ? row('حصة الشركة في التأمينات (20.5%) — للعلم فقط', r.insCompany, '#3b82f6') : ''}
</div>

<div style="background:#0f172a;color:white;padding:18px;border-radius:12px;text-align:center;margin-top:16px;">
    <div style="font-size:10px;opacity:.6;margin-bottom:4px;">صافي الراتب المستحق للصرف</div>
    <div style="font-size:34px;font-weight:900;">${r.net.toLocaleString()} ج.م</div>
    ${r.change > 0 ? `<div style="color:#fbbf24;font-size:11px;margin-top:4px;">فكة متبقية تُرَحَّل للشهر القادم: ${r.change} ج.م</div>` : ''}
</div>

<div style="text-align:center;margin-top:18px;font-size:10px;color:#94a3b8;border-top:1px solid #e2e8f0;padding-top:8px;">
    PayMaster PRO 2026 — تم التطوير والإنشاء بواسطة المهندس محمد صبري — ${new Date().toLocaleDateString('ar-EG')}
</div>`;

    const safeName = e.name.replace(/[^a-zA-Z\u0621-\u064A0-9 ]/g, '');
    _openPrintWindow(content, `كشف راتب — ${e.name}`, `Payslip_${safeName}_${new Date().getFullYear()}.pdf`);
}

/* ════════════════════════════════════════════
   طباعة / PDF كشف الرواتب الإجمالي
════════════════════════════════════════════ */

function printAllSalaries() {
    const ds = isArchiveMode
        ? archives.find(a => a.date === activeArchiveDate)?.data
        : emps;

    if (!ds || ds.length === 0) {
        toast('لا يوجد موظفين', 'warning');
        return;
    }

    const mn = isArchiveMode
        ? activeArchiveDate
        : new Date().toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' });

    const total = ds.reduce((s, e) => {
        const r = (isArchiveMode && e.calculatedSalary) ? e.calculatedSalary : calcSalary(e);
        return s + r.net;
    }, 0);

    const tBase = ds.reduce((s, e) => {
        const bs = (isArchiveMode && e.baseSalary) ? e.baseSalary : e.salary;
        return s + bs;
    }, 0);

    const rows = ds.map((e, i) => {
        const r  = (isArchiveMode && e.calculatedSalary) ? e.calculatedSalary : calcSalary(e);
        const bs = (isArchiveMode && e.baseSalary)        ? e.baseSalary       : e.salary;
        return `
        <tr>
            <td style="text-align:center;font-size:12px;color:#64748b">${i + 1}</td>
            <td style="text-align:right;font-weight:900">${esc(e.name)}</td>
            <td style="color:#64748b">${esc(e.job)}</td>
            <td style="text-align:center">${bs.toLocaleString()} ج.م</td>
            <td style="color:#059669;font-weight:900;font-size:15px;text-align:center">${r.net.toLocaleString()} ج.م</td>
        </tr>`;
    }).join('');

    const content = `
<div style="text-align:center;border-bottom:3px solid #0f172a;padding-bottom:14px;margin-bottom:18px;">
    <div style="font-size:20px;font-weight:900;">Pay<span style="color:#f59e0b">Master</span> PRO 2026</div>
    <div style="color:#64748b;font-size:12px;">كشف الرواتب — ${mn} — سري للإدارة</div>
</div>

${isArchiveMode ? '<div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:6px 14px;font-size:11px;color:#166534;text-align:center;margin-bottom:12px;font-weight:900;">🔒 بيانات أرشيف مجمّدة — الأرقام ثابتة كما تم إغلاق الشهر</div>' : ''}

<table style="width:100%;border-collapse:collapse;background:white;border-radius:12px;overflow:hidden;">
    <thead>
        <tr style="background:#0f172a;">
            <th style="padding:10px;font-size:10px;color:#94a3b8">م</th>
            <th style="padding:10px;font-size:10px;color:#94a3b8;text-align:right">الاسم</th>
            <th style="padding:10px;font-size:10px;color:#94a3b8">الوظيفة</th>
            <th style="padding:10px;font-size:10px;color:#94a3b8">الأساسي</th>
            <th style="padding:10px;font-size:10px;color:#94a3b8">صافي المرتب</th>
        </tr>
    </thead>
    <tbody>
        ${rows}
    </tbody>
    <tfoot>
        <tr style="background:#0f172a;">
            <td colspan="3" style="padding:10px;color:white;font-weight:900;font-size:14px;text-align:center">الإجمالي</td>
            <td style="padding:10px;color:white;font-weight:900;text-align:center">${tBase.toLocaleString()} ج.م</td>
            <td style="padding:10px;color:#10b981;font-weight:900;font-size:15px;text-align:center">${total.toLocaleString()} ج.م</td>
        </tr>
    </tfoot>
</table>

<div style="text-align:center;margin-top:16px;font-size:10px;color:#94a3b8;border-top:1px solid #e2e8f0;padding-top:8px;">
    PayMaster PRO 2026 — تم التطوير والإنشاء بواسطة المهندس محمد صبري — ${new Date().toLocaleDateString('ar-EG')}
</div>`;

    const yr  = new Date().getFullYear();
    const mo  = String(new Date().getMonth() + 1).padStart(2, '0');
    _openPrintWindow(content, `كشف الرواتب — ${mn}`, `Payroll_Master_${yr}_${mo}.pdf`);
}
