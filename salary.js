/**
 * PayMaster PRO 2026 — salary.js
 * محرك حساب الرواتب والضرائب والتأمينات
 *
 * التحسينات المُطبَّقة:
 *  1. منظومة السلف الذكية: خصم القسط من المتبقي فقط
 *  2. تقريب الصافي لأقرب 10 جنيهات بـ Math.round (حفاظاً على حقوق العمال)
 *  3. وعاء ضريبي صحيح: الراتب الثابت × 12 + متغيرات الشهر فقط
 *  4. أيام الجمعة: إضافة يوم واحد إضافي فقط (اليوم الأول مدفوع في الأساسي)
 *  5. نسب التأمين المحدَّثة 2025: موظف 14% — صاحع عمل 20.5%
 *  6. الإعفاء الشخصي الضريبي: 20,000 ج.م سنوياً
 *  7. معاملات الإضافي القانونية: نهاري 1.35 — ليلي 1.70 — عطلة 2.0
 *  8. [جديد] إعادة divisor ضمن مخرجات calcSalary للاستخدام في الأرشفة
 *  9. [جديد] الغياب يُحسب من cashVal الثابت في الـ logs (لا من عدد الأيام × dr الحالي)
 *     مما يمنع Double Deduction ويضمن ثبات الأرقام بأثر رجعي
 */

'use strict';

/* ════════════════════════════════════════════
   مساعدات الوصول إلى بيانات الموظف
════════════════════════════════════════════ */

/**
 * قاسم الراتب اليومي للموظف (26 أو 30)
 * @param {Object} emp
 * @returns {number}
 */
function empDiv(emp) {
    return emp.settings?.divisor || 30;
}

/**
 * ساعات العمل اليومية للموظف
 * @param {Object} emp
 * @returns {number}
 */
function empHrs(emp) {
    return emp.settings?.dailyHours || 8;
}

/**
 * معدل اليوم الواحد بالجنيه
 * @param {Object} emp
 * @returns {number}
 */
function dayRate(emp) {
    return emp.salary / empDiv(emp);
}

/**
 * معدل الساعة الواحدة بالجنيه
 * @param {Object} emp
 * @returns {number}
 */
function hourRate(emp) {
    return dayRate(emp) / empHrs(emp);
}

/* ════════════════════════════════════════════
   حساب ضريبة كسب العمل (السنوية) — شرائح 2026
════════════════════════════════════════════ */

/**
 * حساب الضريبة السنوية وفق شرائح 2026
 * @param {number} annualTaxable - الدخل السنوي الخاضع للضريبة
 * @returns {number} الضريبة السنوية بالجنيه
 */
function calcTax(annualTaxable) {
    if (annualTaxable <= 0) return 0;

    const brackets = [
        { limit: 60000,    rate: 0     },
        { limit: 75000,    rate: 0.025 },
        { limit: 90000,    rate: 0.10  },
        { limit: 220000,   rate: 0.15  },
        { limit: 420000,   rate: 0.20  },
        { limit: Infinity, rate: 0.25  },
    ];

    let tax  = 0;
    let prev = 0;

    for (const b of brackets) {
        if (annualTaxable <= prev) break;
        tax += (Math.min(annualTaxable, b.limit) - prev) * b.rate;
        prev = b.limit;
    }

    return tax;
}

/* ════════════════════════════════════════════
   حساب الراتب الكامل
════════════════════════════════════════════ */

/**
 * حساب الراتب الصافي وجميع مكوناته لموظف معين
 * @param {Object} emp - كائن الموظف
 * @returns {Object} نتيجة الحساب
 */
function calcSalary(emp) {
    const dr      = dayRate(emp);
    const divisor = empDiv(emp);   // [جديد] نُعيده ضمن المخرجات للأرشفة
    const logs    = emp.logs || [];
    const s       = emp.settings || {};

    /* ── الغياب ──
     * [مُعدَّل] نجمع cashVal الثابت من logs الغياب مباشرةً.
     * إذا كان السجل قديماً وليس فيه cashVal (مُضاف قبل هذا التحديث)
     * نستخدم dr الحالي كـ fallback آمن.
     * هذا يمنع Double Deduction ويضمن ثبات الأرشيف.
     */
    const absenceDeduct = logs
        .filter(l => l.type === 'g')
        .reduce((acc, l) => acc + (l.cashVal != null ? l.cashVal : dr), 0);

    const absenceDays = logs.filter(l => l.type === 'g').length; // للإحصاء والعرض فقط

    /* ── الإجازات الرسمية ── */
    const officialDays   = logs.filter(l => l.type === 'r').length;
    const leaveBalance   = s.leaveBalance || 0;
    const unpaidOfficial = Math.max(0, officialDays - leaveBalance);
    const unpaidOfficialDeduct = unpaidOfficial * dr;

    /* ── الخصومات اليدوية ──
     * [مُعدَّل] نقرأ cashVal الثابت (المحسوب وقت التوقيع).
     * إذا لم يوجد cashVal (سجل قديم) نحسب من val × dr كـ fallback.
     */
    const manualDeduct = logs
        .filter(l => l.type === 'deduct')
        .reduce((acc, l) => acc + (l.cashVal != null ? l.cashVal : l.val * dr), 0);

    /* ── التأخيرات ── */
    const lateDeduct = logs
        .filter(l => l.type === 'late')
        .reduce((acc, l) => acc + (l.cashVal || 0), 0);

    /* ── المكافآت والسلف الفورية ── */
    const bonuses = logs
        .filter(l => l.type === 'bonus')
        .reduce((acc, l) => acc + l.val, 0);

    const loans = logs
        .filter(l => l.type === 'loan')
        .reduce((acc, l) => acc + l.val, 0);

    /* ── الإضافي والعلاج ── */
    const extra = logs
        .filter(l => l.type === 'extra')
        .reduce((acc, l) => acc + (l.cashVal || 0), 0);

    const medical = logs
        .filter(l => l.type === 'medical')
        .reduce((acc, l) => acc + (l.cashVal || 0), 0);

    /* ── أيام الجمعة ──
     * اليوم الأول مدفوع بالفعل في الراتب الأساسي،
     * لذا نضيف يوماً واحداً إضافياً فقط لكل يوم جمعة مشغول
     * ليصبح الإجمالي ضعفي الأجر (الأساسي + الإضافي)
     */
    let fridayPay = 0;
    if (s.fridayWorkEnabled && (s.fridayDaysCount || 0) > 0) {
        fridayPay = Math.round(s.fridayDaysCount * dr); // يوم إضافي واحد فقط
    }

    /* ── منظومة السلف الذكية ──
     * monthlyLoanInput : القسط الشهري المحدد
     * loanBalance      : المتبقي من السلفة الإجمالية
     *
     * المنطق:
     *   إذا loanBalance > 0  → اخصم Min(monthlyLoanInput, loanBalance)
     *   إذا loanBalance = 0  → لا خصم على الإطلاق (السلفة منتهية)
     *   إذا loanBalance < 0  → يُعامَل كـ 0 (حماية من قيم سالبة)
     */
    const monthlyLoanInput = s.monthlyLoanInput || 0;
    const loanBalance      = s.loanBalance      || 0;

    const monthlyLoan = loanBalance > 0
        ? Math.min(monthlyLoanInput, loanBalance)
        : 0;

    /* ── الراتب الإجمالي قبل الاستقطاعات القانونية ── */
    const gross = emp.salary
        - absenceDeduct          // [مُعدَّل] من cashVal ثابت
        - unpaidOfficialDeduct
        - manualDeduct           // [مُعدَّل] من cashVal ثابت
        - lateDeduct
        + bonuses
        + extra
        + medical
        + fridayPay;

    /* ── التأمينات الاجتماعية ── */
    let insEmployee = 0;
    let insCompany  = 0;

    if (s.insuranceEnabled) {
        const rawBase = s.insuranceBase || emp.salary;
        const base    = Math.min(Math.max(rawBase, 1850), 15700);
        insEmployee   = Math.round(base * 0.14);   // 14% موظف — قرار 2025
        insCompany    = Math.round(base * 0.205);  // 20.5% صاحب عمل — قرار 2025
    }

    /* ── ضريبة كسب العمل ──
     * الوعاء الصحيح:
     *   الجزء الثابت السنوي  = (الراتب - خصم غياب ثابت - خصومات يدوية) × 12
     *   متغيرات الشهر الحالي = مكافآت + إضافي - تأخيرات + أجر جمعة (مرة واحدة فقط)
     *   الإعفاء السنوي       = التأمينات السنوية (موظف × 12) + الإعفاء الشخصي
     *
     * ملاحظة: السلف والعلاج لا تدخل الوعاء الضريبي
     */
    let tax = 0;
    if (s.taxEnabled) {
        const fixedMonthly      = emp.salary - absenceDeduct - manualDeduct - unpaidOfficialDeduct;
        const annualFixed       = fixedMonthly * 12;
        const monthlyVars       = bonuses + extra - lateDeduct + fridayPay;
        const annualIns         = insEmployee * 12;
        const personalExemption = 20000; // الإعفاء الشخصي السنوي — قانون الضريبة المصري
        const annualTaxable     = Math.max(0, annualFixed + monthlyVars - annualIns - personalExemption);
        tax = Math.round(calcTax(annualTaxable) / 12);
    }

    /* ── صندوق الشهداء (0.5 في الألف من الأساسي) ── */
    let martyrs = 0;
    if (s.martyrsEnabled) {
        martyrs = Math.round(emp.salary * 0.0005);
    }

    /* ── إجمالي الاستقطاعات القانونية ── */
    const totalDed = insEmployee + tax + martyrs;

    /* ── الراتب الصافي ──
     * يُقرَّب لأقرب 10 جنيهات بـ Math.round (لا Math.floor)
     * حفاظاً على حقوق العمال: 4 جنيه → يُكسَر، 5 جنيه → يُرفَع
     * الفكة (change) = الفرق قبل وبعد التقريب، تُرحَّل للشهر القادم
     */
    const rawNet = gross - totalDed - loans - monthlyLoan;
    const net    = Math.round(rawNet / 10) * 10;
    const change = Math.round(rawNet - net); // موجب = فكة ترحل | سالب = كُسِرت لمصلحة العامل

    return {
        gross,
        totalDed,
        net,
        change,
        insEmployee,
        insCompany,
        tax,
        martyrs,
        absenceDays,           // للعرض فقط
        absenceDeduct,         // [جديد] المبلغ الفعلي المخصوم للغياب
        unpaidOfficial,
        manualDeduct,
        lateDeduct,
        bonuses,
        loans,
        extra,
        medical,
        fridayPay,
        monthlyLoan,
        loanBalance,              // المتبقي من السلفة قبل خصم هذا الشهر (للعرض)
        monthlyLoanDeducted: monthlyLoan, // القسط المحسوم فعلياً هذا الشهر
        divisor,               // [جديد] القاسم المستخدم — للأرشفة
    };
}