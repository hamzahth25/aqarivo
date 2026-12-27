/**
 * Arabic for the dashboard, admin, subscription and calculator pages. The key is the English text on the page.
 * Text without an entry stays in English. {{name}} marks a value that is filled in.
 */
export const ARABIC: Record<string, string> = {
    // Statuses
    pending: "قيد الانتظار", "awaiting payment": "بانتظار الدفع", paid: "مدفوع", failed: "فشل", refunded: "مسترد",
    reviewing: "قيد المراجعة", approved: "مقبول", active: "نشط", verified: "موثّق", resolved: "تم الحل", dismissed: "مرفوض",
    rejected: "مرفوض", suspended: "موقوف", draft: "مسودة", archived: "مؤرشف", cancelled: "ملغى", confirmed: "مؤكد",
    completed: "مكتمل", all: "الكل", customer: "عميل", owner: "مالك", admin: "مدير", sold: "مباع", rented: "مؤجر",

    // Shared words
    Actions: "الإجراءات", Status: "الحالة", Date: "التاريخ", Price: "السعر", Type: "النوع", Location: "الموقع", City: "المدينة",
    Country: "الدولة", Listing: "الإعلان", Listings: "الإعلانات", Owner: "المالك", Plan: "الباقة", Amount: "المبلغ", Reference: "المرجع",
    Total: "المجموع", Count: "العدد", Previous: "السابق", Next: "التالي", Save: "حفظ", Cancel: "إلغاء", Close: "إغلاق", Edit: "تعديل",
    Delete: "حذف", Add: "إضافة", View: "عرض", Remove: "إزالة", Apply: "تطبيق", Dismiss: "إغلاق", All: "الكل", From: "من", To: "إلى",
    Currency: "العملة", Name: "الاسم", Email: "البريد الإلكتروني", Role: "الدور", Period: "الفترة", None: "لا يوجد",
    "Page {{page}} of {{pages}}": "صفحة {{page}} من {{pages}}", "Last {{days}} days": "آخر {{days}} يوماً", "{{days}} days": "{{days}} يوماً",

    // Admin overview
    "Admin Dashboard": "لوحة الإدارة", "Manage users, properties, reviews, and subscriptions on AQARIVO.": "إدارة المستخدمين والعقارات والمراجعات والاشتراكات في أكاريفو.",
    "Users ({{count}} suspended)": "المستخدمون ({{count}} موقوف)", "Total Properties": "إجمالي العقارات", "Pending Reviews": "بانتظار المراجعة",
    "Open Reports": "بلاغات مفتوحة", "Active Subscriptions": "اشتراكات نشطة", "Revenue, last 30 days": "الإيرادات، آخر 30 يوماً",
    "Views, last 30 days": "المشاهدات، آخر 30 يوماً", "Featured Now": "مميزة الآن", "Recent Listing Reviews": "أحدث الإعلانات للمراجعة",
    "View All Reviews": "عرض كل المراجعات", "No listings waiting for review": "لا توجد إعلانات بانتظار المراجعة",
    "Manage users": "إدارة المستخدمين", "Manage properties": "إدارة العقارات", "Pending reviews": "بانتظار المراجعة", "Open reports": "البلاغات المفتوحة",
    Payments: "المدفوعات", Statistics: "الإحصاءات", "Featured listings": "الإعلانات المميزة", Subscriptions: "الاشتراكات",

    // Users
    Users: "المستخدمون", "Search accounts and activate or suspend them.": "ابحث عن الحسابات وفعّلها أو أوقفها.",
    "Search by name or email": "ابحث بالاسم أو البريد", "All roles": "كل الأدوار", Customer: "عميل", Admin: "مدير", "All statuses": "كل الحالات",
    Active: "نشط", Suspended: "موقوف", "No users found": "لا يوجد مستخدمون", "Try a different search or filter.": "جرّب بحثاً أو فلتراً آخر.",
    Joined: "تاريخ الانضمام", Protected: "محمي", "Admin accounts cannot be suspended": "لا يمكن إيقاف حسابات المديرين", Suspend: "إيقاف", Activate: "تفعيل",
    "Suspend {{name}}? They will be blocked immediately.": "إيقاف {{name}}؟ سيُحظر الحساب فوراً.",

    // Listing review
    Properties: "العقارات", "Review listings and manage the reference data they use.": "راجع الإعلانات وأدر البيانات المرجعية.",
    "Listing reviews": "مراجعة الإعلانات", "Reference data": "البيانات المرجعية", Submitted: "تاريخ الإرسال", "Review {{title}}": "مراجعة {{title}}",
    "Review listing": "مراجعة الإعلان", "No pending listings": "لا توجد إعلانات قيد الانتظار", "No approved listings": "لا توجد إعلانات مقبولة",
    "No rejected listings": "لا توجد إعلانات مرفوضة", "No archived listings": "لا توجد إعلانات مؤرشفة",
    "Review note (required to reject or archive)": "ملاحظة المراجعة (مطلوبة للرفض أو الأرشفة)", Approve: "قبول", Reject: "رفض", Archive: "أرشفة",
    Verify: "توثيق", "Remove verification": "إزالة التوثيق", Unverify: "إزالة التوثيق",
    "Write a note explaining why you reject this listing.": "اكتب ملاحظة توضح سبب رفض هذا الإعلان.",
    "Write a note explaining why you archive this listing.": "اكتب ملاحظة توضح سبب أرشفة هذا الإعلان.",
    Countries: "الدول", Cities: "المدن", "Property types": "أنواع العقارات", Amenities: "المرافق", "English name": "الاسم بالإنجليزية",
    "Arabic name": "الاسم بالعربية", Code: "الرمز", Slug: "المعرّف", "Choose…": "اختر…", "{{field}} is required.": "{{field}} مطلوب.",
    "2 letters, e.g. LB": "حرفان، مثل LB", "3 letters, e.g. LBP": "3 أحرف، مثل LBP", "Optional; built from the English name": "اختياري؛ يُنشأ من الاسم الإنجليزي",
    "Delete \"{{name}}\"? This cannot be undone.": "حذف «{{name}}»؟ لا يمكن التراجع.", "In use, so it cannot be deleted": "مستخدم، لذلك لا يمكن حذفه",
    "Nothing here yet": "لا يوجد شيء بعد",

    // Reports
    Reports: "البلاغات", "Investigate reported listings and resolve or dismiss them.": "راجع الإعلانات المبلّغ عنها واتخذ قراراً بشأنها.",
    "No reports here": "لا توجد بلاغات هنا", Reason: "السبب", "Reported by": "المُبلّغ", "Report details": "تفاصيل البلاغ", "Open listing": "فتح الإعلان",
    "Decision note": "ملاحظة القرار", "Start reviewing": "بدء المراجعة", Resolve: "حل البلاغ", "Write a note about your decision.": "اكتب ملاحظة حول قرارك.",
    "Misleading information": "معلومات مضللة", "Fake or duplicate listing": "إعلان وهمي أو مكرر", "Wrong price": "سعر غير صحيح",
    "Property not available": "العقار غير متاح", "Inappropriate content": "محتوى غير لائق",

    // Platform statistics and charts
    "Platform Statistics": "إحصاءات المنصة", "Users, listings, reports, subscriptions and payments over time.": "المستخدمون والإعلانات والبلاغات والاشتراكات والمدفوعات عبر الوقت.",
    "Dates are UTC days. Views count page views, not people, so they are not unique visitors. Totals marked “now” ignore the date range.":
        "التواريخ بتوقيت UTC. تُحسب مشاهدات الصفحات لا الأشخاص، فهي ليست زواراً فريدين. المجاميع المعلّمة «الآن» لا تتأثر بالفترة.",
    "Choose a start date that is not after the end date.": "اختر تاريخ بداية لا يتجاوز تاريخ النهاية.",
    "New users, {{days}} days": "مستخدمون جدد، {{days}} يوماً", "Views, {{days}} days": "المشاهدات، {{days}} يوماً", "Revenue, {{days}} days": "الإيرادات، {{days}} يوماً",
    "Listings created, {{days}} days": "إعلانات جديدة، {{days}} يوماً", "Reports filed, {{days}} days": "بلاغات جديدة، {{days}} يوماً",
    "Subscriptions started in period": "اشتراكات بدأت في الفترة", "New users per day": "المستخدمون الجدد يومياً", "New listings per day": "الإعلانات الجديدة يومياً",
    "Views per day": "المشاهدات يومياً", "Revenue per day (USD)": "الإيرادات يومياً (USD)", users: "مستخدمين", listings: "إعلانات", views: "مشاهدات",
    "Listings now": "الإعلانات الآن", "Reports now": "البلاغات الآن", "Active subscribers now": "المشتركون النشطون الآن", Subscribers: "المشتركون", "(off)": "(متوقفة)",
    "All-time revenue {{revenue}} · {{pending}} pending · {{failed}} failed in period · {{refunded}} refunded.":
        "إجمالي الإيرادات {{revenue}} · {{pending}} قيد الانتظار · {{failed}} فشلت في الفترة · {{refunded}} مستردة.",
    "View as table": "عرض كجدول", Day: "اليوم",

    // Subscriptions and payments
    "Subscription Plans": "باقات الاشتراك", "Set prices and listing limits for each plan, and review all payments.": "حدد الأسعار وحدود الإعلانات لكل باقة وراجع المدفوعات.",
    "Choose the plan that fits your real estate needs on AQARIVO.": "اختر الباقة التي تناسب احتياجاتك العقارية في أكاريفو.",
    "Changes apply to new purchases only. Owners keep the price and limits they bought until their plan ends.":
        "تنطبق التغييرات على المشتريات الجديدة فقط. يحتفظ المالكون بالسعر والحدود التي اشتروها حتى انتهاء باقتهم.",
    Days: "الأيام", Featured: "المميزة", "Owners now": "المالكون الآن", Off: "متوقفة", "New plan": "باقة جديدة", "Edit {{name}}": "تعديل {{name}}", "e.g. gold": "مثل gold",
    "Price (USD)": "السعر (USD)", "Duration (days)": "المدة (أيام)", "Listing limit": "حد الإعلانات", "Featured limit": "حد الإعلانات المميزة",
    "Available to owners": "متاحة للمالكين", "(the free plan stays on)": "(الباقة المجانية تبقى متاحة)",
    "Enter the plan name in English and Arabic.": "أدخل اسم الباقة بالإنجليزية والعربية.", "Price must be 0 or more.": "يجب أن يكون السعر 0 أو أكثر.",
    "Duration must be at least 1 day.": "يجب ألا تقل المدة عن يوم واحد.", "Listing limit must be at least 1.": "يجب ألا يقل حد الإعلانات عن 1.",
    "Featured limit cannot be negative.": "لا يمكن أن يكون حد الإعلانات المميزة سالباً.", "Featured placements cannot exceed the listing limit.": "لا يمكن أن تتجاوز الإعلانات المميزة حد الإعلانات.",
    "Enter a plan code, e.g. gold.": "أدخل رمز الباقة، مثل gold.", "Payment history": "سجل المدفوعات", "No payments yet.": "لا توجد مدفوعات بعد.",
    "No payments found.": "لم يُعثر على مدفوعات.", "All payments": "كل المدفوعات", Plans: "الباقات", Section: "القسم",
    "Payment received. Your plan updates in a few seconds. This is Stripe test mode, so no real money moved.": "تم استلام الدفعة. تتحدث باقتك خلال ثوانٍ. هذا وضع اختبار Stripe، فلم تُنقل أموال حقيقية.",
    "Payment cancelled. You were not charged and your plan has not changed.": "أُلغي الدفع. لم يُخصم منك أي مبلغ ولم تتغير باقتك.",
    "Current plan": "الباقة الحالية", "Listings used": "الإعلانات المستخدمة", "Featured used": "المميزة المستخدمة",
    "Payments run in Stripe test mode. Use the test card 4242 4242 4242 4242 with any future date and any CVC. No real money is charged.":
        "تعمل المدفوعات في وضع اختبار Stripe. استخدم البطاقة 4242 4242 4242 4242 مع أي تاريخ مستقبلي وأي رمز CVC. لا يُخصم مال حقيقي.",
    "Up to {{count}} listings": "حتى {{count}} إعلاناً", "{{count}} featured placements": "{{count}} إعلانات مميزة", "Basic listing exposure": "ظهور أساسي للإعلانات",
    "Priority support": "دعم ذو أولوية", "Standard support": "دعم عادي", "/ month": "/ شهر", "Choose {{name}}": "اختر {{name}}", "Included without payment": "متاحة دون دفع",

    // Featured listings
    "Featured Listings": "الإعلانات المميزة", "Promote your approved listings on the marketplace, within your plan.": "روّج لإعلاناتك المقبولة في السوق ضمن باقتك.",
    "Featured used ({{plan}} plan)": "المميزة المستخدمة (باقة {{plan}})", "Placements left": "المتبقي", "Longest promotion now": "أطول ترويج متاح الآن",
    "Your {{plan}} plan does not include featured placements.": "باقتك {{plan}} لا تشمل إعلانات مميزة.", "See plans": "عرض الباقات", "Promotion length": "مدة الترويج",
    "No approved listings yet": "لا توجد إعلانات مقبولة بعد", Promotion: "الترويج", "until {{date}}": "حتى {{date}}", "Not featured": "غير مميز", Feature: "تمييز",
    "A promotion ends by itself on its end date and never runs past your subscription. Rejecting or archiving a listing also ends it.":
        "ينتهي الترويج تلقائياً في تاريخه ولا يتجاوز اشتراكك. رفض الإعلان أو أرشفته ينهيه أيضاً.",
    "Stop promoting \"{{title}}\"?": "إيقاف ترويج «{{title}}»؟", "\"{{title}}\" is now featured for {{days}} days.": "أصبح «{{title}}» مميزاً لمدة {{days}} يوماً.",
    "\"{{title}}\" is no longer featured.": "لم يعد «{{title}}» مميزاً.", "Only an available listing can be featured": "يمكن تمييز الإعلان المتاح فقط",
    "Your plan has no featured placements": "باقتك لا تشمل إعلانات مميزة", "You have used all your featured placements": "استخدمت كل إعلاناتك المميزة",
    "Your plan ends too soon to start a promotion": "تنتهي باقتك قريباً جداً لبدء ترويج",

    // Owner analytics
    "Listing Analytics": "تحليلات الإعلانات", "See how often your listings are viewed.": "تابع عدد مشاهدات إعلاناتك.",
    "These numbers count page views, not people. One person opening a listing three times is three views, so they are not unique visitors.":
        "تحسب هذه الأرقام مشاهدات الصفحات لا الأشخاص. فتح شخص واحد للإعلان ثلاث مرات يعني ثلاث مشاهدات.",
    "Some listings here are demo data (their titles start with [Demo]).": "بعض الإعلانات هنا بيانات تجريبية (تبدأ عناوينها بـ [Demo]).",
    "All listings": "كل الإعلانات", "Views, last {{days}} days": "المشاهدات، آخر {{days}} يوماً", "Views, all time": "إجمالي المشاهدات", "Listings tracked": "الإعلانات المتابَعة",
    "No listings to show yet": "لا توجد إعلانات بعد", "Views appear here once your approved listings are opened by visitors.": "تظهر المشاهدات هنا عندما يفتح الزوار إعلاناتك المقبولة.",
    "No views in this period yet.": "لا توجد مشاهدات في هذه الفترة.", "Views by listing": "المشاهدات حسب الإعلان", "Views (all time)": "المشاهدات (الإجمالي)",
    "Views in period": "المشاهدات في الفترة", "Last viewed": "آخر مشاهدة", Never: "أبداً",

    // Calculators
    "Mortgage Calculator": "حاسبة الرهن العقاري", "Estimate your monthly repayment.": "قدّر القسط الشهري.", "Property price": "سعر العقار", "Down payment": "الدفعة الأولى",
    "Interest rate (% per year)": "نسبة الفائدة (% سنوياً)", "Term (years)": "المدة (سنوات)", "Estimated monthly payment": "القسط الشهري التقديري", "Loan amount": "مبلغ القرض",
    "Total interest": "إجمالي الفائدة", "Total repaid": "إجمالي المدفوع",
    "This is an estimate for information only, not a loan offer. Assumes a fixed rate and equal monthly payments. Fees, insurance and taxes are not included.":
        "هذا تقدير للمعلومات فقط وليس عرض قرض. يفترض فائدة ثابتة وأقساطاً شهرية متساوية، ولا يشمل الرسوم والتأمين والضرائب.",
    "Price must be greater than 0 and at most 1,000,000,000,000.": "يجب أن يكون السعر أكبر من 0 ولا يتجاوز 1,000,000,000,000.",
    "Down payment cannot be negative or empty.": "لا يمكن أن تكون الدفعة الأولى سالبة أو فارغة.", "Down payment must be less than the price.": "يجب أن تكون الدفعة الأولى أقل من السعر.",
    "Interest rate must be between 0 and 100%.": "يجب أن تكون نسبة الفائدة بين 0 و100%.", "Term must be a whole number from 1 to 50 years.": "يجب أن تكون المدة عدداً صحيحاً من 1 إلى 50 سنة.",
    "Investment Calculator": "حاسبة الاستثمار", "Estimate rental yield and compare two scenarios.": "قدّر عائد الإيجار وقارن بين حالتين.", "Purchase price": "سعر الشراء",
    "Upfront costs (fees, repairs)": "التكاليف الأولية (رسوم، إصلاحات)", "Upfront costs": "التكاليف الأولية", "Monthly rent": "الإيجار الشهري", "Annual expenses": "المصاريف السنوية",
    "Purchase price must be greater than 0.": "يجب أن يكون سعر الشراء أكبر من 0.", "Purchase price is too large.": "سعر الشراء كبير جداً.",
    "Gross yield": "العائد الإجمالي", "Net yield": "العائد الصافي", ROI: "العائد على الاستثمار", "Net annual income": "صافي الدخل السنوي", "Payback period": "فترة الاسترداد",
    "Never at these numbers": "غير ممكن بهذه الأرقام", "{{years}} years": "{{years}} سنة",
    "annual rent ÷ purchase price × 100": "الإيجار السنوي ÷ سعر الشراء × 100", "(annual rent − annual expenses) ÷ purchase price × 100": "(الإيجار السنوي − المصاريف السنوية) ÷ سعر الشراء × 100",
    "(annual rent − annual expenses) ÷ (purchase price + upfront costs) × 100": "(الإيجار السنوي − المصاريف السنوية) ÷ (سعر الشراء + التكاليف الأولية) × 100",
    "(purchase price + upfront costs) ÷ net annual income": "(سعر الشراء + التكاليف الأولية) ÷ صافي الدخل السنوي",
    "Scenario A": "الحالة A", "Scenario B": "الحالة B", Comparison: "المقارنة", "Both scenarios are equal": "الحالتان متساويتان", "Scenario {{name}} is higher": "الحالة {{name}} أعلى",
    "Fix the inputs above to see the comparison.": "صحّح القيم أعلاه لعرض المقارنة.", "Currency (both scenarios)": "العملة (للحالتين)",
    "Both scenarios use the same currency, so the comparison is like for like.": "تستخدم الحالتان العملة نفسها لتكون المقارنة عادلة.", "How it is calculated": "طريقة الحساب",
    "Assumes full occupancy and fixed rent and expenses. Excludes financing, taxes and price changes. These are estimates, not guarantees or financial advice.":
        "يفترض إشغالاً كاملاً وإيجاراً ومصاريف ثابتة، ولا يشمل التمويل والضرائب وتغيّر الأسعار. هذه تقديرات وليست ضمانات أو نصيحة مالية.",
};
