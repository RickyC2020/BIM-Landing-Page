export type Language = 'en' | 'zh';

export interface FeatureItem {
  id: string;
  title: string;
  description: string;
  highlights: string[];
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface LegalClause {
  heading: string;
  body: string;
}

export interface PricingTier {
  id: string;
  name: string;
  badge?: string;
  price: string;
  yearlyPrice?: string;
  period: string;
  yearlyPeriod?: string;
  priceNote: string;
  yearlyPriceNote?: string;
  yearlySavingsBadge?: string;
  subtitle: string;
  bullets: string[];
  cta: string;
  popular?: boolean;
}

export interface TranslationContent {
  meta: {
    brandName: string;
    brandFull: string;
    tagline: string;
  };
  nav: {
    features: string;
    pricing: string;
    support: string;
    privacy: string;
    terms: string;
    login: string;
    register: string;
  };
  hero: {
    badge: string;
    title: string;
    subtitle: string;
    primaryCta: string;
    secondaryCta: string;
    availability: string;
    currencyPill: string;
    gctPill: string;
    bilingualPill: string;
  };
  preview: {
    headerTitle: string;
    headerSub: string;
    liveBadge: string;
    tabs: {
      overview: string;
      alerts: string;
      credit: string;
    };
    metrics: {
      payableLabel: string;
      gctLabel: string;
      alertsLabel: string;
      alertsSub: string;
    };
    tableHeaders: {
      supplier: string;
      invoice: string;
      due: string;
      amount: string;
      status: string;
    };
    statuses: {
      unpaid: string;
      overdue: string;
      paid: string;
    };
    priceAlertsTitle: string;
    priceAlertsSub: string;
    previousUnit: string;
    currentUnit: string;
    reorderBtn: string;
    reorderSent: string;
    gctNote: string;
    scanBanner: string;
  };
  features: {
    eyebrow: string;
    title: string;
    items: FeatureItem[];
  };
  pricing: {
    eyebrow: string;
    title: string;
    subtitle: string;
    billingMonthly: string;
    billingYearly: string;
    billingSavingsPill: string;
    autoScanQuotaStatus: string;
    tiers: PricingTier[];
    trustNote: string;
  };
  pricingModal: {
    title: string;
    subtitle: string;
    currentPlanBadge: string;
    recommendedBadge: string;
    selectPlanBtn: string;
    upgradePlanBtn: string;
    downgradePlanBtn: string;
    selectedNoteTitle: string;
    selectedNoteBody: string;
    selectedDowngradeTitle: string;
    selectedDowngradeBody: string;
    backToProfileBtn: string;
    closeBtn: string;
  };
  support: {
    eyebrow: string;
    title: string;
    contactTitle: string;
    emailLabel: string;
    emailValue: string;
    emailNote: string;
    whatsappLabel: string;
    whatsappValue: string;
    whatsappNote: string;
    hoursLabel: string;
    hoursValue: string;
    faqTitle: string;
    faqs: FaqItem[];
  };
  legal: {
    eyebrow: string;
    title: string;
    effectiveDate: string;
    privacy: {
      title: string;
      intro: string;
      clauses: LegalClause[];
    };
    terms: {
      title: string;
      intro: string;
      clauses: LegalClause[];
    };
  };
  modal: {
    signInTitle: string;
    registerTitle: string;
    signInSubtitle: string;
    registerSubtitle: string;
    signInTab: string;
    registerTab: string;
    storeNameLabel: string;
    storeNamePlaceholder: string;
    emailLabel: string;
    emailPlaceholder: string;
    confirmEmailLabel: string;
    confirmEmailPlaceholder: string;
    emailMismatchError: string;
    passwordLabel: string;
    passwordPlaceholder: string;
    confirmPasswordLabel: string;
    confirmPasswordPlaceholder: string;
    passwordMismatchError: string;
    passwordTooShortError: string;
    forgotPassword: string;
    submitSignIn: string;
    submitRegister: string;
    needAccountPrefix: string;
    haveAccountPrefix: string;
    switchToRegisterLink: string;
    switchToSignInLink: string;
    successTitle: string;
    successBody: string;
    closeBtn: string;
    welcomeTitle: string;
    welcomeSubtitle: string;
    mobileRoleTitle: string;
    mobileRoleDesc: string;
    continueToPortalBtn: string;
    storeLinksNote: string;
    portalBannerTitle: string;
    portalBannerDesc: string;
  };
  footer: {
    description: string;
    linksTitle: string;
    copyright: string;
  };
  portalLedger: {
    totalInvoicesLabel: string;
    totalSavedInvoicesLabel: string;
    showingFilteredSub: string;
    paidTotalLabel: string;
    unpaidBalanceLabel: string;
    overduePayablesLabel: string;
    overdueInvoicesSub: string;
    dueNext7DaysLabel: string;
    upcomingInvoicesSub: string;
    topPayableSupplierLabel: string;
    allSettledSub: string;
    unpaidInvoicesSub: string;
    itemsCountLabel: string;
    colSku: string;
    colDescription: string;
    colQty: string;
    colUnitPrice: string;
    colLineTotal: string;
    colDate: string;
    colInvoiceNo: string;
    colStatus: string;
    colTotal: string;
    noLineItems: string;
    markPaidBtn: string;
    markUnpaidBtn: string;
    statusUpdateError: string;
    editBtn: string;
    viewInvoiceBtn: string;
    hideInvoiceBtn: string;
    noScanAvailable: string;
    editModalTitle: string;
    editSupplierLabel: string;
    editInvoiceNoLabel: string;
    editDateLabel: string;
    editStatusLabel: string;
    editLineItemsTitle: string;
    addItemBtn: string;
    removeItemBtn: string;
    itemDescPlaceholder: string;
    recalculateBtn: string;
    editSubtotalLabel: string;
    editTaxLabel: string;
    editTotalLabel: string;
    cancelBtn: string;
    saveChangesBtn: string;
    savingChangesBtn: string;
    saveError: string;
    divideTotalByQty: string;
    keepTotalRecalcUnitPrice: string;
    possibleLineTotalInUnitPrice: string;
    splitByQtyLabel: string;
    qtyPriceTotalMismatch: string;
    fixTotalBtn: string;
    setQtyToBtn: string;
    qbCsvBtn: string;
    unpostedQbFilter: string;
    qbPostedBadge: string;
    markQbPostedBtn: string;
    sortByLabel: string;
    sortDate: string;
    sortSupplier: string;
    sortNewest: string;
    sortOldest: string;
    sortAZ: string;
    sortZA: string;
    exchangeRateLabel: string;
    rotate: string;
    rotate90: string;
  };
  portalTabs: {
    ledger: string;
    suppliers: string;
    support: string;
  };
  portalSuppliers: {
    title: string;
    subtitle: string;
    addSupplierBtn: string;
    searchPlaceholder: string;
    filters: readonly [string, string, string, string];
    sortOwing: string;
    sortTotal: string;
    sortInvoices: string;
    sortName: string;
    totalSuppliersLabel: string;
    totalInvoicedLabel: string;
    paidTotalLabel: string;
    amountOwingLabel: string;
    unpaidCountLabel: string;
    invoicesCountLabel: string;
    lastInvoiceLabel: string;
    creditTermsLabel: string;
    noCreditTerms: string;
    callBtn: string;
    whatsappBtn: string;
    editBtn: string;
    deleteBtn: string;
    confirmDelete: string;
    viewInvoicesBtn: string;
    hideInvoicesBtn: string;
    topItemsLabel: string;
    invoicesTabLabel: string;
    itemsOrderedCount: string;
    avgUnitPrice: string;
    totalSpent: string;
    noSuppliers: string;
    noSupplierInvoices: string;
    modalAddTitle: string;
    modalEditTitle: string;
    fieldName: string;
    fieldCategory: string;
    fieldPhone: string;
    fieldWhatsapp: string;
    fieldAccountCode: string;
    fieldCreditTerms: string;
    fieldNotes: string;
    notesPlaceholder: string;
    saveBtn: string;
    savingBtn: string;
    cancelBtn: string;
    saveError: string;
    priceHikeAlertsLabel: string;
    priceHikeBadge: string;
    priceHikeBannerTitle: string;
    prevPriceLabel: string;
    selectAllBtn: string;
    clearSelectionBtn: string;
    showPriceHikesOnlyBtn: string;
    orderQtyLabel: string;
    sendViaWhatsappBtn: string;
    checkStockBtn: string;
    lastOrderQtyLabel: string;
    reorderForecastLabel: string;
    forecastPendingLabel: string;
    forecastOverdueLabel: string;
    forecastOverdueSimpleLabel: string;
    forecastDueTodayLabel: string;
    forecastDueInLabel: string;
    forecastDueSoonLabel: string;
    forecastStockedLabel: string;
    forecastNextLabel: string;
    forecastDormantLabel: string;
    forecastCadenceLabel: string;
    dueBadgeShort: string;
    lastOrderedPrefix: string;
    notRestockingBtn: string;
    restockBtn: string;
    supplierLogo: string;
    uploadLogo: string;
    changeLogo: string;
    removeLogo: string;
    deleteLogo: string;
    suppliersWithBalanceLabel: string;
    ofTotalSuppliersSub: string;
    settledSuppliersSub: string;
    overdueSuppliersLabel: string;
    overdueInvoicesCountSub: string;
    itemsReadyToReorderLabel: string;
    acrossSuppliersSub: string;
    notRestockingBadge: string;
    dismissAlertBtn: string;
    dismissAllAlertsBtn: string;
    acknowledgeBtn: string;
    creditTermsFullLabel: string;
    unpaidInvoicesLabel: string;
    whatsappRestockTemplate: string;
    whatsappGreetingTemplate: string;
  };
  batchUpload: {
    modalTitle: string;
    queueCount: string;
    addMoreFiles: string;
    autoScanAll: string;
    saveAllReady: string;
    savingProgress: string;
    statusQueued: string;
    statusScanning: string;
    statusReady: string;
    statusFailed: string;
    statusQuotaPaused: string;
    statusSaved: string;
    retryBtn: string;
    enterManuallyBtn: string;
    removeBtn: string;
    quotaWarning: string;
    quotaExhausted: string;
    duplicateBadge: string;
    priceHikeBadge: string;
    summaryReady: string;
    summarySaved: string;
    emptySelectPrompt: string;
    dropMultiHint: string;
    statusStaged: string;
    qualityChecklistStep: string;
    qualityChecklistTitle: string;
    qualityChecklistDesc: string;
    qualityTipFlat: string;
    qualityTipLighting: string;
    qualityTipLegible: string;
    chooseMethodLabel: string;
    autoScanSub: string;
    manualEntryAll: string;
    manualEntrySub: string;
    swapFileBtn: string;
    batchCapNotice: string;
    batchAddCapNotice: string;
    batchAtLimitLabel: string;
    qualityYesBtn: string;
    qualityNoBtn: string;
    qualityNoWarning: string;
    autoScanSingleBtn: string;
  };
}

export const translations: Record<Language, TranslationContent> = {
  en: {
    meta: {
      brandName: 'BIM',
      brandFull: 'Business Invoice Manager',
      tagline: 'Wholesale & Retail Ledger for Jamaica',
    },
    nav: {
      features: 'Features',
      pricing: 'Pricing',
      support: 'Support & FAQ',
      privacy: 'Privacy',
      terms: 'Terms',
      login: 'Log In',
      register: 'Register',
    },
    hero: {
      badge: 'Built for Retail & Wholesale Stores',
      title: 'Snap Your Supplier Invoices. Stay on Top of Bills & Price Changes.',
      subtitle:
        'Stop digging through stacks of paper receipts or missing hidden supplier price hikes. Snap an invoice on mobile or drag and drop images and PDF receipts in the Web Portal to record every item, track due dates, and reorder on WhatsApp—synced across iPhone, iPad, Android, and Web.',
      primaryCta: 'Get Early Access',
      secondaryCta: 'See how it works',
      availability: 'iPhone, iPad, Android & Web Portal',
      currencyPill: 'USD · JMD · CAD · GBP · EUR · CNY',
      gctPill: 'Customizable Local Tax Rates',
      bilingualPill: 'English & 简体中文',
    },
    preview: {
      headerTitle: 'Kingston Central Mart',
      headerSub: 'Live Merchant Ledger · JMD / USD',
      liveBadge: 'Synced · iPad + iPhone',
      tabs: {
        overview: 'Balances',
        alerts: 'Price Creep (2)',
        credit: 'Credit Terms',
      },
      metrics: {
        payableLabel: 'Open Supplier Payables',
        gctLabel: 'MTD Claimable GCT (15%)',
        alertsLabel: 'Price-Creep Alerts',
        alertsSub: 'vs. prior invoice',
      },
      tableHeaders: {
        supplier: 'Supplier',
        invoice: 'Invoice #',
        due: 'Due',
        amount: 'Total',
        status: 'Status',
      },
      statuses: {
        unpaid: 'Due Soon',
        overdue: 'Overdue',
        paid: 'Paid',
      },
      priceAlertsTitle: 'Detected Unit Cost Increases',
      priceAlertsSub: 'Automatically flagged from scanned supplier line items',
      previousUnit: 'Prev',
      currentUnit: 'Now',
      reorderBtn: 'WhatsApp Reorder',
      reorderSent: 'Drafted WhatsApp order!',
      gctNote: 'Includes 15% Jamaica GCT breakdown & PDF export',
      scanBanner: 'Last scanned: 4 mins ago via iPhone Camera · Cloud image backed up',
    },
    features: {
      eyebrow: 'Why Store Owners Love BIM',
      title: 'Simple tools for your counter and back office',
      items: [
        {
          id: 'scanning',
          title: 'Scan on Mobile or Upload Images & PDFs on Web',
          description:
            'Drag and drop image and PDF supplier invoices into the Web Portal—or snap paper receipts with our upcoming mobile apps. Auto Scan reads supplier names, line items, prices, and taxes, or choose manual entry anytime.',
          highlights: ['Mobile & Web drag-and-drop', 'Image & PDF receipts', 'Auto Scan or manual entry'],
        },
        {
          id: 'price-creep',
          title: 'Catch Supplier Price Increases',
          description:
            'BIM remembers what you paid last time and flags you right away if a supplier quietly raises the price on any item.',
          highlights: ['Compares past prices', 'Instant ▲ +% alerts', 'Protects your profit'],
        },
        {
          id: 'credit-gct',
          title: 'Organize Your Ledger & Never Miss a Due Date',
          description:
            'Sort invoices by Invoice Date or Date Added, edit or delete entries anytime, and track Paid, Due, and Overdue balances with customizable local tax rates and one-click PDF or QuickBooks CSV exports.',
          highlights: ['Date & Date Added sort', 'Edit, delete & due alerts', 'PDF & QuickBooks CSV'],
        },
        {
          id: 'whatsapp',
          title: 'One-Tap WhatsApp Reordering',
          description:
            'Keep all your suppliers in one place and send ready-to-go restock lists straight to their WhatsApp with a single tap.',
          highlights: ['Saved supplier contacts', 'Ready-to-send lists', 'One-tap WhatsApp'],
        },
        {
          id: 'sync',
          title: 'Real-Time Sync Across Mobile, Tablet & Web Portal',
          description:
            'Administrators manage the full ledger, PDF/image uploads, settings, and supplier prices on mobile or the Web Portal, while staff join with an Admin-issued code for focused scan-and-save access.',
          highlights: ['Mobile + Web Portal sync', '1 Admin + Staff Codes', 'Focused scan-and-save view'],
        },
        {
          id: 'bilingual',
          title: 'Switch Between English & Chinese',
          description:
            'Use the entire app in English or Simplified Chinese (简体中文) with one tap so every member of your team can work comfortably.',
          highlights: ['English & 简体中文', 'One-tap language switch', 'Shared store account'],
        },
      ],
    },
    pricing: {
      eyebrow: 'Simple Pricing',
      title: 'Start free, upgrade when your store grows',
      subtitle: 'Transparent monthly or yearly plans billed securely via Paddle. Cancel anytime.',
      billingMonthly: 'Monthly',
      billingYearly: 'Yearly',
      billingSavingsPill: 'Save ~17%',
      autoScanQuotaStatus: 'Auto-Scans: {used} / {limit} used ({remaining} remaining)',
      tiers: [
        {
          id: 'starter',
          name: 'Starter',
          price: '$0',
          yearlyPrice: '$0',
          period: '/ month',
          yearlyPeriod: '/ month',
          priceNote: 'Free forever',
          yearlyPriceNote: 'Free forever',
          subtitle: 'Try BIM out with light weekly deliveries',
          bullets: [
            'Up to 15 Auto Scans/mo (unlimited manual entry)',
            '1 total device (0 staff codes) + Web Portal',
            'Drag-and-drop image & PDF upload on Web',
            'Basic price-hike alerts (vs. prior invoice)',
            'Track bill due dates & local taxes',
          ],
          cta: 'Start Free',
        },
        {
          id: 'shop-pro',
          name: 'Shop Pro',
          // badge: 'Most Popular',
          popular: true,
          price: '$19.99',
          yearlyPrice: '$189.99',
          period: '/ month',
          yearlyPeriod: '/ year',
          priceNote: 'Billed monthly • Cancel anytime',
          yearlyPriceNote: 'Billed yearly • Cancel anytime',
          yearlySavingsBadge: 'Save ~21%',
          subtitle: 'For active supermarkets, mini-marts & retail shops',
          bullets: [
            'Up to 250 Auto Scans/mo (unlimited manual entry)',
            '3 total devices (1 Admin + 2 staff codes) + Web Portal',
            'Drag-and-drop image & PDF upload on Web',
            'Full supplier price-hike tracking & history',
            'One-tap WhatsApp restock reordering',
            'Full cloud backup of receipt photos & PDFs',
          ],
          cta: 'Get Shop Pro',
        },
        {
          id: 'multi-store',
          name: 'Wholesale & Multi-Store',
          price: '$44.99',
          yearlyPrice: '$449.99',
          period: '/ month',
          yearlyPeriod: '/ year',
          priceNote: 'Billed monthly • Cancel anytime',
          yearlyPriceNote: 'Billed yearly • Cancel anytime',
          yearlySavingsBadge: 'Save ~17% · 2 months free',
          subtitle: 'For high-volume wholesalers & multi-branch stores',
          bullets: [
            'Up to 1,000 Auto Scans/mo (unlimited manual entry)',
            '10 total devices (1 Admin + 9 staff codes) + Web Portal',
            'Drag-and-drop image & PDF upload on Web',
            'Full supplier price-hike tracking & margin reports',
            'Ledger sorting (Date & Date Added) + edit/delete',
            'PDF & QuickBooks CSV exports for your accountant',
          ],
          cta: 'Get Multi-Store',
        },
      ],
      trustNote:
        'Prices listed in USD. Paddle securely processes checkout and handles applicable taxes and currency conversion. Catching just one hidden supplier price hike can pay for months of BIM.',
    },
    pricingModal: {
      title: 'Choose Your Plan Tier',
      subtitle: 'Compare monthly and yearly limits across invoice scans, devices, and staff access.',
      currentPlanBadge: 'Current Plan',
      recommendedBadge: 'Most Popular',
      selectPlanBtn: 'Select {plan}',
      upgradePlanBtn: 'Upgrade to {plan}',
      downgradePlanBtn: 'Downgrade to {plan}',
      selectedNoteTitle: 'Ready to upgrade to {plan}?',
      selectedNoteBody:
        'Subscriptions are billed securely through the BIM Ledger iOS or Android mobile app under your store account ({email}). Open the mobile app → Settings → Subscription to activate {plan} instantly.',
      selectedDowngradeTitle: 'Ready to downgrade to {plan}?',
      selectedDowngradeBody:
        'Plan changes are managed securely through the BIM Ledger iOS or Android mobile app under your store account ({email}). Open the mobile app → Settings → Subscription to downgrade to {plan}.',
      backToProfileBtn: 'Back to Profile',
      closeBtn: 'Close',
    },
    support: {
      eyebrow: 'Support & FAQ',
      title: 'We are here to help your store run smoothly',
      contactTitle: 'Talk to Our Support Team',
      emailLabel: 'Email Support',
      emailValue: 'support@biminvoice.com',
      emailNote: 'We usually reply within 1 business day',
      whatsappLabel: 'Merchant Onboarding & Help',
      whatsappValue: '1 (876) 370-5242',
      whatsappNote: 'Mon – Fri · Priority assistance for store admins & teams',
      hoursLabel: 'Support Hours',
      hoursValue: 'Mon – Fri · 9:00 AM – 5:00 PM EST',
      faqTitle: 'Common Questions',
      faqs: [
        {
          id: 'sync',
          question: 'Can I scan on my phone and upload or manage invoices on the Web Portal?',
          answer:
            'Yes! Everything uploaded in the Web Portal syncs instantly via the cloud—and as the iOS and Android companion apps roll out, mobile scans will sync automatically to the same store account. You can drag and drop receipt photos or PDF utility bills on the web, sort by Invoice Date or Date Added, edit or delete entries, and export PDF or CSV statements anytime.',
        },
        {
          id: 'scan-quota',
          question: 'How does the monthly scan quota work?',
          answer:
            'Your monthly scan quota is only counted when you run Auto Scan to extract invoice fields automatically. Entering an invoice manually or saving and editing an already-scanned invoice never uses extra scan quota.',
        },
        {
          id: 'currency-gct',
          question: 'Which currencies and local tax rates does BIM support?',
          answer:
            'Supports 6 global currencies (USD, JMD, CAD, GBP, EUR, CNY) with automatic device-region detection and cached exchange rates. You can also set your store\'s exact local tax rate (GCT, VAT, GST & Sales Tax) in Settings—and BIM automatically reads the tax printed on each receipt.',
        },
        {
          id: 'staff-codes',
          question: 'How do staff members join without seeing my full store account?',
          answer:
            'Administrators manage the main store account, settings, and full financial ledger. Staff members simply enter an Admin-issued code—no separate email or password needed—giving them scan-and-save access in a focused, limited view.',
        },
        {
          id: 'security',
          question: 'Are my supplier prices and store records kept private?',
          answer:
            'Yes. Your invoice photos, PDFs, supplier prices, and bill records are encrypted and visible only to your store account. We never share or sell your business information to anyone.',
        },
        {
          id: 'bilingual-staff',
          question: 'Can my staff use English while I check the app in Chinese?',
          answer:
            'Yes! Anyone on your team can switch between English and Simplified Chinese (简体中文) with one tap—across both the mobile app and the Web Portal—without changing or duplicating any saved invoices.',
        },
        {
          id: 'price-hikes',
          question: 'How does BIM detect supplier price hikes?',
          answer:
            'Whenever you upload or scan a supplier invoice, BIM compares each line item\'s unit cost against your store\'s historical price for that product. If a supplier raises a unit cost, BIM flags the hike immediately so you can review the change and adjust your retail pricing before losing margin.',
        },
        {
          id: 'price-hike-accuracy',
          question: 'What if a price-hike alert looks inaccurate due to pack sizes, promos, or faded receipts?',
          answer:
            'BIM matches pack sizes and product names when comparing unit costs, and lets you review or edit any scanned line item anytime. If an alert came from a one-off promotional discount, a pack-size switch (such as single units vs. a 24-pack case), or a faded thermal print misread, simply edit the quantity or unit cost—BIM updates your baseline right away so future alerts stay accurate.',
        },
        {
          id: 'reorder-accuracy',
          question: 'How does BIM calculate reorder reminders, and how can I keep them accurate?',
          answer:
            'BIM estimates restock timing from your historical purchase intervals for each supplier and product rather than live POS register sales. To keep reminders accurate, verify that each entry\'s Invoice Date matches the actual delivery date—especially when uploading older bills in batches—and log all deliveries for that supplier.',
        },
        {
          id: 'cancel-export',
          question: 'Can I cancel my subscription or export my data anytime?',
          answer:
            'Yes. There are no long-term contracts—you can upgrade, downgrade, or cancel your plan anytime from Store Profile & Account, and you can export your invoice statements and line-item records to PDF or CSV whenever you need.',
        },
      ],
    },
    legal: {
      eyebrow: 'Legal & Compliance',
      title: 'Privacy Policy & Terms of Service',
      effectiveDate: 'Last Updated: December 6, 2026',
      privacy: {
        title: 'Privacy Policy',
        intro:
          'BIM (Business Invoice Manager) respects the confidentiality of your business records. This Privacy Policy explains how we collect, use, and protect information across the BIM mobile/tablet apps (iOS & Android) and the BIM Web Portal (biminvoice.com).',
        clauses: [
          {
            heading: '1. Information We Collect & Device Permissions',
            body: 'We collect account details you provide (such as your business name, email address, and optional contact number) and the business documents you scan or upload, including supplier invoices, receipts, line-item pricing, credit terms, and currency/tax figures. On mobile devices, Camera and Photo Library permissions are used solely to capture or select invoice images for scanning. Optional Biometric App Lock (Face ID / Fingerprint) is evaluated strictly on-device by your operating system and is never transmitted to BIM servers.',
          },
          {
            heading: '2. How We Use Your Data',
            body: 'Your data is used solely to provide BIM core functionality: OCR invoice extraction, cross-device cloud sync across iPhone, iPad, Android, and Web Portal, price-change detection, credit due-date reminders, reorder forecasts, PDF/CSV exports, and customer support.',
          },
          {
            heading: '3. Data Storage, Local Caching & Security',
            body: 'All data is encrypted in transit using HTTPS/TLS and encrypted at rest on Google Firebase (Firebase Authentication, Cloud Firestore, and Firebase Storage). Sensitive mobile preferences and offline caches are protected on-device using encrypted storage. We retain your invoices and images while your account remains active.',
          },
          {
            heading: '4. No Sale of Merchant Data',
            body: 'We do not sell, rent, or trade your supplier lists, purchase prices, or invoice records to third parties, advertisers, or competitors. Cloud storage and OCR processing providers act strictly as data processors under confidentiality obligations.',
          },
          {
            heading: '5. Cookies & Browser Storage',
            body: 'The BIM Web Portal uses only strictly necessary cookies and browser session/local storage required to authenticate admin and staff portal sessions via Firebase, remember language preferences (EN / 中文), and secure subscription checkout and billing sessions via Paddle. BIM does not use advertising or cross-site tracking cookies.',
          },
          {
            heading: '6. Account Deletion, Billing & Contact',
            body: 'You can access, export, or permanently delete your account and all cloud records (invoices, receipt images, supplier records, staff access codes, and profile data) directly via Settings > Delete Account & Data on both mobile and web. Active Apple App Store, Google Play, or Paddle subscriptions must be canceled separately in their respective billing portals. Contact support@biminvoice.com or WhatsApp 1-876-370-5242 with any privacy questions.',
          },
        ],
      },
      terms: {
        title: 'Terms of Service',
        intro:
          'Business Invoice Manager ("BIM") is operated by Ricardo Campbell (St. James, Jamaica). By downloading, accessing, or using BIM on mobile or Web, you agree to these Terms of Service on behalf of yourself and the business entity you represent.',
        clauses: [
          {
            heading: '1. License & Permitted Use',
            body: 'BIM grants you a limited, non-exclusive, non-transferable license to use the application on Web (biminvoice.com), iPhone, iPad, and Android devices for managing your internal wholesale or retail invoices, receipts, and supplier workflows.',
          },
          {
            heading: '2. Subscriptions, Billing & Cancellation',
            body: 'Paid plans (Shop Pro and Wholesale & Multi-Store) may be purchased via Apple App Store, Google Play, or our web reseller Paddle.com (Merchant of Record for web orders, subject to Paddle’s Buyer Terms at https://www.paddle.com/legal/buyer-terms). Subscriptions renew automatically until canceled through the respective billing portal (App Store, Google Play, or Paddle). Deleting your BIM account does not automatically cancel an external store subscription.',
          },
          {
            heading: '3. Accuracy of Scanned Data & Tax Compliance',
            body: 'While BIM uses automated scanning to extract line items, totals, and local tax figures, you are responsible for reviewing scanned entries before relying on them for supplier payments, accounting, or local tax filings. BIM is a workflow tool and does not provide legal or tax advice.',
          },
          {
            heading: '4. Account & Staff Access Responsibility',
            body: 'You are responsible for maintaining the security of your account login, device passcodes, Biometric App Lock, and Staff Access Codes, as well as all activity performed by staff granted access to your merchant workspace.',
          },
          {
            heading: '5. Availability & Limitation of Liability',
            body: 'We strive for high availability and reliable cloud sync, but services are provided on an "as is" and "as available" basis. To the maximum extent permitted by law, Business Invoice Manager and Ricardo Campbell shall not be liable for indirect, incidental, or consequential damages, including lost profits or missed supplier discounts.',
          },
          {
            heading: '6. Updates & Operator Contact',
            body: 'We may update these Terms from time to time and will reflect the revised Last Updated date on this page. Business Invoice Manager is operated by Ricardo Campbell (St. James, Jamaica). Support and legal inquiries may be directed to support@biminvoice.com or WhatsApp 1-876-370-5242.',
          },
        ],
      },
    },
    modal: {
      signInTitle: 'Log In',
      registerTitle: 'Create Account',
      signInSubtitle: 'Access your BIM store ledger.',
      registerSubtitle: 'Set up your BIM store account.',
      signInTab: 'Log In',
      registerTab: 'Create Account',
      storeNameLabel: 'Store / Business Name',
      storeNamePlaceholder: 'e.g. Tropical Star Mart',
      emailLabel: 'Email',
      emailPlaceholder: 'you@yourstore.com',
      confirmEmailLabel: 'Confirm Email',
      confirmEmailPlaceholder: 'Re-enter your email',
      emailMismatchError: 'Email addresses do not match.',
      passwordLabel: 'Password',
      passwordPlaceholder: 'Enter your password',
      confirmPasswordLabel: 'Confirm Password',
      confirmPasswordPlaceholder: 'Re-enter your password',
      passwordMismatchError: 'Passwords do not match',
      passwordTooShortError: 'Password must be at least 6 characters',
      forgotPassword: 'Forgot Password?',
      submitSignIn: 'Log In',
      submitRegister: 'Create Account',
      needAccountPrefix: 'or',
      haveAccountPrefix: 'or',
      switchToRegisterLink: 'Create Account',
      switchToSignInLink: 'Back to Log In',
      successTitle: 'You are signed in!',
      successBody: 'Your BIM workspace is ready.',
      closeBtn: 'Close',
      welcomeTitle: 'Account Created!',
      welcomeSubtitle:
        'Your BIM store account is ready. Sign in on the mobile app to start scanning.',
      mobileRoleTitle: 'Scan on Mobile · Manage on Web',
      mobileRoleDesc:
        'Invoice scanning is done in the BIM mobile app. This web portal is for viewing synced records, managing store & staff settings, and downloading PDF/CSV ledgers.',
      continueToPortalBtn: 'Continue to Web Portal',
      storeLinksNote: 'Use your new email and password to sign in on your phone or tablet.',
      portalBannerTitle: 'Scan Invoices on the BIM Mobile App',
      portalBannerDesc:
        'Invoice scanning happens in the BIM mobile app for iPhone, iPad, and Android. This web portal is for viewing synced records, managing store settings, and exporting PDF/CSV ledgers.',
    },
    footer: {
      description:
        'Business Invoice Manager (BIM) helps wholesale and retail merchants digitize supplier invoices, track due dates, and catch supplier price hikes to protect margins.',
      linksTitle: 'Navigation',
      copyright:
        '© 2026 Business Invoice Manager. Operated by Ricardo Campbell. Payments and order processing are conducted by our online reseller and Merchant of Record, Paddle.com.',
    },
    portalLedger: {
      totalInvoicesLabel: 'Invoices Shown',
      totalSavedInvoicesLabel: 'Total Saved Invoices',
      showingFilteredSub: 'Showing {shown} of {total}',
      paidTotalLabel: 'Paid Total',
      unpaidBalanceLabel: 'Unpaid Balance',
      overduePayablesLabel: 'Overdue Payables',
      overdueInvoicesSub: '{count} overdue',
      dueNext7DaysLabel: 'Due Within 7 Days',
      upcomingInvoicesSub: '{count} upcoming',
      topPayableSupplierLabel: 'Top Payable Supplier',
      allSettledSub: 'All settled',
      unpaidInvoicesSub: '{count} unpaid',
      itemsCountLabel: 'Items',
      colSku: 'SKU',
      colDescription: 'Description',
      colQty: 'Qty',
      colUnitPrice: 'Unit Price',
      colLineTotal: 'Total',
      colDate: 'Date',
      colInvoiceNo: 'Invoice #',
      colStatus: 'Status',
      colTotal: 'Total',
      noLineItems: 'No line items recorded for this invoice.',
      divideTotalByQty: 'Divide Total by Qty',
      keepTotalRecalcUnitPrice: 'Keep Total & Recalc Unit Price',
      possibleLineTotalInUnitPrice: 'Possible line total in unit price',
      splitByQtyLabel: 'Split by Qty',
      qtyPriceTotalMismatch: 'Qty × Unit Price ≠ Line Total',
      fixTotalBtn: 'Fix Total',
      setQtyToBtn: 'Set Qty to {qty}',
      qbCsvBtn: 'QuickBooks CSV',
      unpostedQbFilter: 'Unposted to QB',
      qbPostedBadge: 'QB Posted',
      markQbPostedBtn: 'Mark QB',
      markPaidBtn: 'Mark Paid',
      markUnpaidBtn: 'Mark Unpaid',
      statusUpdateError: 'Could not update payment status in cloud. Please try again.',
      editBtn: 'Edit',
      viewInvoiceBtn: 'View Invoice',
      hideInvoiceBtn: 'Hide Invoice',
      noScanAvailable: 'No scan attached',
      editModalTitle: 'Edit Invoice Record',
      editSupplierLabel: 'Supplier Name',
      editInvoiceNoLabel: 'Invoice #',
      editDateLabel: 'Invoice Date',
      editStatusLabel: 'Payment Status',
      editLineItemsTitle: 'Line Items',
      addItemBtn: 'Add Item',
      removeItemBtn: 'Remove item',
      itemDescPlaceholder: 'Item description',
      recalculateBtn: 'Auto-Sum from Items',
      editSubtotalLabel: 'Subtotal',
      editTaxLabel: 'Tax Amount',
      editTotalLabel: 'Invoice Total',
      cancelBtn: 'Cancel',
      saveChangesBtn: 'Save to Cloud',
      savingChangesBtn: 'Saving…',
      saveError: 'Failed to save invoice changes to cloud. Please try again.',
      sortByLabel: 'Sort by',
      sortDate: 'Invoice Date',
      sortSupplier: 'Supplier',
      sortNewest: 'Newest first',
      sortOldest: 'Oldest first',
      sortAZ: 'A–Z',
      sortZA: 'Z–A',
      exchangeRateLabel: 'Rate',
      rotate: 'Rotate',
      rotate90: 'Rotate 90°',
    },
    portalTabs: {
      ledger: 'Ledgers',
      suppliers: 'Suppliers',
      support: 'Support',
    },
    portalSuppliers: {
      title: 'Suppliers & Payables',
      subtitle: 'Track balances owed, credit terms, contacts, and purchased items per supplier.',
      addSupplierBtn: 'Add Supplier',
      searchPlaceholder: 'Search supplier, category, phone, or code…',
      filters: ['All', 'Has Balance', 'Overdue', 'Settled'],
      sortOwing: 'Amount Owing',
      sortTotal: 'Total Invoiced',
      sortInvoices: 'Invoice Count',
      sortName: 'Supplier Name',
      totalSuppliersLabel: 'Suppliers',
      totalInvoicedLabel: 'Total Invoiced',
      paidTotalLabel: 'Paid Total',
      amountOwingLabel: 'Total Amount Owing',
      unpaidCountLabel: 'Unpaid',
      invoicesCountLabel: 'Invoices',
      lastInvoiceLabel: 'Last Invoice',
      creditTermsLabel: 'Terms',
      noCreditTerms: 'Set Terms',
      callBtn: 'Call',
      whatsappBtn: 'WhatsApp',
      editBtn: 'Edit',
      deleteBtn: 'Delete',
      confirmDelete: 'Remove this supplier profile? Linked invoices will remain in your ledger.',
      viewInvoicesBtn: 'Re-order',
      hideInvoicesBtn: 'Hide Details',
      topItemsLabel: 'Purchased Items',
      invoicesTabLabel: 'Supplier Invoices',
      itemsOrderedCount: 'Orders',
      avgUnitPrice: 'Last Unit Price',
      totalSpent: 'Total Spent',
      noSuppliers: 'No suppliers match your current search or filter.',
      noSupplierInvoices: 'No invoices recorded for this supplier yet.',
      modalAddTitle: 'Add Supplier',
      modalEditTitle: 'Edit Supplier Profile',
      fieldName: 'Supplier Name',
      fieldCategory: 'Category',
      fieldPhone: 'Phone Number',
      fieldWhatsapp: 'WhatsApp Number',
      fieldAccountCode: 'Account#',
      fieldCreditTerms: 'Credit Terms',
      fieldNotes: 'Notes',
      notesPlaceholder: 'Delivery schedule, rep name, bank details…',
      saveBtn: 'Save Supplier',
      savingBtn: 'Saving…',
      cancelBtn: 'Cancel',
      saveError: 'Failed to save supplier profile to cloud. Please try again.',
      priceHikeAlertsLabel: 'Price Hike Alerts',
      priceHikeBadge: 'Price Hike',
      priceHikeBannerTitle: 'Unit Price Increases Detected',
      prevPriceLabel: 'Prev',
      selectAllBtn: 'Select All',
      clearSelectionBtn: 'Clear',
      showPriceHikesOnlyBtn: 'Price Hikes Only',
      orderQtyLabel: 'Order Qty',
      sendViaWhatsappBtn: 'Send via WhatsApp',
      checkStockBtn: 'Check Stock',
      lastOrderQtyLabel: 'Last Order Qty',
      reorderForecastLabel: 'Re-order Forecast',
      forecastPendingLabel: 'Pending history',
      forecastOverdueLabel: 'Overdue {days}d',
      forecastOverdueSimpleLabel: 'Overdue',
      forecastDueTodayLabel: 'Due today',
      forecastDueInLabel: 'Due in {days}d',
      forecastDueSoonLabel: 'Due soon',
      forecastStockedLabel: 'Stocked',
      forecastNextLabel: 'Next: {date}',
      forecastDormantLabel: 'Dormant',
      forecastCadenceLabel: '~{qty} / {days}d',
      dueBadgeShort: '{count} due',
      lastOrderedPrefix: 'Last ordered',
      notRestockingBtn: 'Not Restocking',
      restockBtn: 'Restock',
      supplierLogo: 'Supplier Logo',
      uploadLogo: 'Upload Logo',
      changeLogo: 'Change Logo',
      removeLogo: 'Remove Logo',
      deleteLogo: 'Delete Logo',
      suppliersWithBalanceLabel: 'Suppliers With Balance',
      ofTotalSuppliersSub: '{count} of {total}',
      settledSuppliersSub: '{count} settled',
      overdueSuppliersLabel: 'Overdue Suppliers',
      overdueInvoicesCountSub: '{count} overdue invoices',
      itemsReadyToReorderLabel: 'Items Ready to Re-order',
      acrossSuppliersSub: 'Across {count} suppliers',
      notRestockingBadge: 'Not restocking',
      dismissAlertBtn: 'Dismiss',
      dismissAllAlertsBtn: 'Dismiss All',
      acknowledgeBtn: 'Acknowledge',
      creditTermsFullLabel: 'Credit Terms',
      unpaidInvoicesLabel: 'Unpaid Invoices',
      whatsappRestockTemplate:
        'Hello {supplier}, we would like to place a restock order for:\n{items}\n\nPlease confirm availability and delivery.',
      whatsappGreetingTemplate:
        'Hello {supplier}, I would like to check on an order.',
    },
    batchUpload: {
      modalTitle: 'Batch Upload & Scan Invoices',
      queueCount: '{count} / 10 invoices',
      addMoreFiles: 'Add Files',
      autoScanAll: 'Auto-Scan All',
      saveAllReady: 'Save All Ready ({count})',
      savingProgress: 'Saving {current} / {total}...',
      statusQueued: 'Queued',
      statusScanning: 'Scanning...',
      statusReady: 'Ready',
      statusFailed: 'Failed',
      statusQuotaPaused: 'Quota Limit',
      statusSaved: 'Saved',
      retryBtn: 'Retry',
      enterManuallyBtn: 'Enter Manually',
      removeBtn: 'Remove',
      quotaWarning:
        'Remaining Auto-Scan quota: {remaining}. {paused} item(s) paused—enter them manually or upgrade your plan.',
      quotaExhausted:
        'Monthly Auto-Scan quota reached (0 remaining). Enter invoice details manually or upgrade your plan.',
      duplicateBadge: 'Possible Duplicate',
      priceHikeBadge: '▲ +{percent}% Hike',
      summaryReady: '{ready} ready',
      summarySaved: '{saved} saved',
      emptySelectPrompt:
        'Select an invoice from the queue on the left to review or edit its details.',
      dropMultiHint:
        'Select or drop multiple images (JPG, PNG, HEIC) or PDFs to batch-scan',
      statusStaged: 'Staged',
      qualityChecklistStep: 'Pre-Scan Quality Check',
      qualityChecklistTitle: 'Are all receipts flat, well-lit, and clear?',
      qualityChecklistDesc:
        'Review each staged image on the left before scanning. Remove or replace any blurry photo so you never waste a scan.',
      qualityTipFlat: 'Receipt is flat & uncropped',
      qualityTipLighting: 'Well-lit with no harsh glare or shadows',
      qualityTipLegible: 'Supplier, line items & totals are sharp',
      chooseMethodLabel: 'Choose Upload Method',
      autoScanSub: 'Uses {needed} scan(s) · {remaining} remaining this month',
      manualEntryAll: 'Manual Entry',
      manualEntrySub: 'Unlimited · 0 scans used',
      swapFileBtn: 'Replace File',
      batchCapNotice:
        'Maximum 10 invoices per batch — only the first 10 files were added.',
      batchAddCapNotice:
        'Maximum 10 invoices per batch — added {added} file(s) up to the 10-invoice limit.',
      batchAtLimitLabel: '10 / 10 Max',
      qualityYesBtn: 'Yes',
      qualityNoBtn: 'No',
      qualityNoWarning:
        'Please replace or remove any blurry, dark, or cropped receipts on the left, then select Yes to continue.',
      autoScanSingleBtn: 'Auto-Scan Item',
    },
  },
  zh: {
    meta: {
      brandName: 'BIM',
      brandFull: '商业发票管家 (Business Invoice Manager)',
      tagline: '专为牙买加批发与零售商户打造',
    },
    nav: {
      features: '核心功能',
      pricing: '价格方案',
      support: '支持与问答',
      privacy: '隐私政策',
      terms: '服务条款',
      login: '登录',
      register: '注册',
    },
    hero: {
      badge: '专为批发与零售门店打造',
      title: '拍下供应商发票，轻松管账防涨价。',
      subtitle:
        '告别成堆纸质单据和不知不觉的供应商涨价。用手机拍下发票，或在管理员网页端拖放图片与 PDF 单据，自动记录商品明细、追踪付款日，并在 WhatsApp 一键补货——在 iPhone、iPad、Android 与网页端实时同步。',
      primaryCta: '获取抢先体验',
      secondaryCta: '了解运作方式',
      availability: '支持 iPhone、iPad、Android 与网页端',
      currencyPill: '支持 USD · JMD · CAD · GBP · EUR · CNY',
      gctPill: '支持自定义本地税率',
      bilingualPill: '英文与简体中文',
    },
    preview: {
      headerTitle: '金斯敦中心超市 (示例)',
      headerSub: '实时商户账本 · JMD / USD',
      liveBadge: '已同步 · iPad + iPhone',
      tabs: {
        overview: '应付账款',
        alerts: '涨价预警 (2)',
        credit: '账期状态',
      },
      metrics: {
        payableLabel: '未结供应商应付款',
        gctLabel: '本月可抵扣 GCT (15%)',
        alertsLabel: '单价上涨预警',
        alertsSub: '对比上次进货价',
      },
      tableHeaders: {
        supplier: '供应商',
        invoice: '发票号',
        due: '到期日',
        amount: '金额',
        status: '状态',
      },
      statuses: {
        unpaid: '即将到期',
        overdue: '已逾期',
        paid: '已结清',
      },
      priceAlertsTitle: '检测到商品进货单价上涨',
      priceAlertsSub: '根据扫描的供应商发票明细自动对比标红',
      previousUnit: '上次',
      currentUnit: '本次',
      reorderBtn: 'WhatsApp 补货',
      reorderSent: '已生成 WhatsApp 订货草稿！',
      gctNote: '包含 15% 牙买加 GCT 税额明细及 PDF 导出',
      scanBanner: '最近扫描：4 分钟前通过 iPhone 相机 · 原图已云端备份',
    },
    features: {
      eyebrow: '店主为什么选择 BIM',
      title: '收银台与后台管账的得力助手',
      items: [
        {
          id: 'scanning',
          title: '手机拍照或网页端上传图片与 PDF',
          description:
            '将图片或 PDF 供应商发票直接拖放至网页端门户，或使用即将上线的手机应用拍摄纸质单据。自动扫描即可识别供应商名称、商品明细、单价与税额，也可随时选择手动录入。',
          highlights: ['手机端 + 网页端拖放', '支持图片与 PDF 账单', '自动扫描或手动录入'],
        },
        {
          id: 'price-creep',
          title: '自动发现涨价',
          description:
            '自动对比历史进货价，一旦供应商悄悄涨价，立刻发出提醒，守住您的利润。',
          highlights: ['对比历史进货价', '即时 ▲ +% 提醒', '守住门店利润'],
        },
        {
          id: 'credit-gct',
          title: '账本灵活整理，不错过付款日',
          description:
            '支持按发票日期或添加时间排序、随时编辑或删除记录，已付/待付/逾期一目了然，并支持自定义本地税率与一键导出 PDF 或 QuickBooks CSV。',
          highlights: ['按日期或添加时间排序', '支持编辑、删除与提醒', 'PDF 与 QuickBooks CSV'],
        },
        {
          id: 'whatsapp',
          title: 'WhatsApp 一键补货',
          description:
            '集中管理所有供应商联系方式，一键生成补货清单并直接发送到对方 WhatsApp。',
          highlights: ['集中保存供应商', '自动生成补货单', '一键发送 WhatsApp'],
        },
        {
          id: 'sync',
          title: '手机、平板与管理员网页端实时同步',
          description:
            '管理员可在手机或网页端掌控完整账本、PDF/图片上传、门店设置与供应商报价；店员只需输入管理员发放的邀请码即可加入，仅开放拍照录单权限与精简受限视图。',
          highlights: ['移动端 + 网页端同步', '1 位管理员 + 员工邀请码', '精简录单受限视图'],
        },
        {
          id: 'bilingual',
          title: '中英文一键切换',
          description:
            '一键切换英文或简体中文界面，店员与店主都能轻松上手。',
          highlights: ['英文与简体中文', '一键切换语言', '团队共享账本'],
        },
      ],
    },
    pricing: {
      eyebrow: '清晰透明的方案',
      title: '免费起步，随门店增长随时升级',
      subtitle: '支持按月或按年透明计费，通过 Paddle 安全结算，随时可取消。',
      billingMonthly: '按月付费',
      billingYearly: '按年付费',
      billingSavingsPill: '省 ~17%',
      autoScanQuotaStatus: '本月自动扫描：已用 {used} / {limit} 次（剩余 {remaining} 次）',
      tiers: [
        {
          id: 'starter',
          name: '入门免费版',
          price: '$0',
          yearlyPrice: '$0',
          period: '/ 月',
          yearlyPeriod: '/ 月',
          priceNote: '永久免费',
          yearlyPriceNote: '永久免费',
          subtitle: '适合轻度进货与试用体验',
          bullets: [
            '每月最多 15 次自动扫描（手动录入不限次数）',
            '1 台设备（0 个员工邀请码）+ 网页端',
            '网页端支持拖放图片与 PDF 上传',
            '基础涨价提醒（对比上次进货价）',
            '追踪付款日与本地税额',
          ],
          cta: '免费开始',
        },
        {
          id: 'shop-pro',
          name: '门店专业版',
          badge: '最受欢迎',
          popular: true,
          price: '$19.99',
          yearlyPrice: '$189.99',
          period: '/ 月',
          yearlyPeriod: '/ 年',
          priceNote: '按月订阅 • 随时取消',
          yearlyPriceNote: '按年订阅 • 随时取消',
          yearlySavingsBadge: '立省约 21%',
          subtitle: '适合日常进货频繁的超市与零售门店',
          bullets: [
            '每月最多 250 次自动扫描（手动录入不限次数）',
            '3 台设备同步（1 位管理员 + 2 个员工邀请码）+ 网页端',
            '网页端支持拖放图片与 PDF 上传',
            '完整供应商涨价追踪与历史走势',
            'WhatsApp 一键发送补货单',
            '发票原件照片与 PDF 云端永久备份',
          ],
          cta: '选择门店专业版',
        },
        {
          id: 'multi-store',
          name: '批发与多店版',
          price: '$44.99',
          yearlyPrice: '$449.99',
          period: '/ 月',
          yearlyPeriod: '/ 年',
          priceNote: '按月订阅 • 随时取消',
          yearlyPriceNote: '按年订阅 • 随时取消',
          yearlySavingsBadge: '立省约 17% · 免费 2 个月',
          subtitle: '适合大型批发商与多门店连锁经营',
          bullets: [
            '每月最多 1,000 次自动扫描（手动录入不限次数）',
            '10 台设备同步（1 位管理员 + 9 个员工邀请码）+ 网页端',
            '网页端支持拖放图片与 PDF 上传',
            '完整供应商涨价追踪与利润分析报告',
            '支持按日期/添加时间排序及编辑删除',
            '一键导出 PDF 与 QuickBooks CSV 对账表格',
          ],
          cta: '选择多店版',
        },
      ],
      trustNote:
        '以上价格以美元 (USD) 标示，由 Paddle 安全处理结账、适用税费及当地货币换算。只需发现一次供应商隐性涨价，即可省回几个月的订阅费用。',
    },
    pricingModal: {
      title: '选择您的订阅方案',
      subtitle: '对比每月发票扫描次数、设备数量与员工邀请码额度，按需升级。',
      currentPlanBadge: '当前方案',
      recommendedBadge: '最受欢迎',
      selectPlanBtn: '选择 {plan}',
      upgradePlanBtn: '升级到 {plan}',
      downgradePlanBtn: '降级到 {plan}',
      selectedNoteTitle: '准备好升级到 {plan} 了吗？',
      selectedNoteBody:
        '订阅通过 BIM Ledger 手机端（iOS App Store / Google Play）安全计费。请使用当前门店账号 ({email}) 登录手机端 → 设置 → 订阅管理，即可立即开通 {plan}。',
      selectedDowngradeTitle: '准备降级到 {plan} 吗？',
      selectedDowngradeBody:
        '订阅方案变更通过 BIM Ledger 手机端（iOS App Store / Google Play）安全管理。请使用当前门店账号 ({email}) 登录手机端 → 设置 → 订阅管理，即可降级至 {plan}。',
      backToProfileBtn: '返回门店资料',
      closeBtn: '关闭',
    },
    support: {
      eyebrow: '支持与常见问题',
      title: '随时为您提供贴心支持，让门店运转更省心',
      contactTitle: '联系支持团队',
      emailLabel: '电子邮件支持',
      emailValue: 'support@biminvoice.com',
      emailNote: '通常在 1 个工作日内回复',
      whatsappLabel: '门店配置与客服支持',
      whatsappValue: '1 (876) 370-5242',
      whatsappNote: '周一至周五 · 为店主与团队提供优先协助',
      hoursLabel: '服务时间',
      hoursValue: '周一至周五 · 9:00 AM – 5:00 PM EST',
      faqTitle: '常见问题',
      faqs: [
        {
          id: 'sync',
          question: '我可以用手机拍照录单，并在管理员网页端上传或管理发票吗？',
          answer:
            '可以！您在网页后台上传的所有发票都会实时云端同步；随着 iOS 与 Android 配套应用陆续上线，手机端扫描的发票也将自动同步到同一门店账户。您可以在网页端拖放发票照片或 PDF 账单，按发票日期或添加时间排序、编辑或删除记录，并随时导出 PDF 或 CSV 报表。',
        },
        {
          id: 'scan-quota',
          question: '每月的扫描次数额度是如何计算的？',
          answer:
            '仅在您点击“自动扫描”识别发票字段时消耗扫描额度。选择手动录入，或保存、编辑已扫描的发票，都不会重复扣除扫描次数。',
        },
        {
          id: 'currency-gct',
          question: 'BIM 支持哪些货币和本地税率？',
          answer:
            '支持 6 种常用货币（USD、JMD、CAD、GBP、EUR、CNY），自动识别设备所在地区并缓存实时汇率。您可以在设置中自定义门店适用税率（支持 GCT、VAT、GST 及消费税），扫描时自动识别发票上的实际税额。',
        },
        {
          id: 'staff-codes',
          question: '店员如何在不查看完整财务账本的情况下加入？',
          answer:
            '管理员负责管理门店主账户、设置和完整账本；店员只需输入管理员发放的邀请码即可加入（无需单独注册邮箱密码），仅获得拍照录单权限并进入精简的受限视图。',
        },
        {
          id: 'security',
          question: '我的进货价格和门店账目会保密吗？',
          answer:
            '会的。您的发票照片、PDF、供应商报价和账单记录都经过加密保护，只有您的门店账户可以查看。我们绝不会向任何人分享或出售您的商业信息。',
        },
        {
          id: 'bilingual-staff',
          question: '店员用英文界面、我自己用中文界面可以吗？',
          answer:
            '完全可以！店里的任何人都可以一键在英文和简体中文之间切换界面（手机端与网页端均支持），而且不会改动或重复任何已保存的发票记录。',
        },
        {
          id: 'price-hikes',
          question: 'BIM 如何发现供应商涨价？',
          answer:
            '每当您上传或扫描供应商发票时，BIM 都会将每项商品的单价与您店铺的历史采购价格进行比对。如果供应商上调了单价，BIM 会立即标记涨价提醒，方便您及时核对并调整零售价格，避免利润受损。',
        },
        {
          id: 'price-hike-accuracy',
          question: '如果因包装规格、促销折扣或热敏小票模糊导致涨价提醒不准确怎么办？',
          answer:
            'BIM 在比对单价时会自动识别包装规格和商品名称，并支持随时核对与编辑识别明细。如果提醒是由临时促销降价、包装规格变化（例如单瓶与 24 瓶整箱）或热敏小票字迹模糊引起，只需修改数量或单价，BIM 便会立即更新基准价格，确保后续比对准确无误。',
        },
        {
          id: 'reorder-accuracy',
          question: 'BIM 如何计算补货提醒？怎样保持提醒时间准确？',
          answer:
            'BIM 根据您对各供应商及商品的历史采购周期来估算补货时间，而非依赖实时收银 POS 销售数据。为保持提醒准确，请确保每张发票的「发票日期」与实际到货日期一致（批量补录旧账单时尤为重要），并完整记录该供应商的每次进货。',
        },
        {
          id: 'cancel-export',
          question: '我可以随时取消订阅或导出数据吗？',
          answer:
            '可以。BIM 没有长期合约限制，您可以随时在「店铺资料与账户」中升级、降级或取消套餐，也可以随时将发票账单和商品明细导出为 PDF 或 CSV 文件。',
        },
      ],
    },
    legal: {
      eyebrow: '法律与合规',
      title: '隐私政策与服务条款',
      effectiveDate: '最后更新日期：2026 年 12 月 6 日',
      privacy: {
        title: '隐私政策 (Privacy Policy)',
        intro:
          'BIM（商业发票管家 / Business Invoice Manager）高度重视您的商业记录保密性。本隐私政策说明您在使用 BIM 移动/平板应用（iOS 与 Android）及网页端门户（biminvoice.com）时，我们如何收集、使用和保护您的信息。',
        clauses: [
          {
            heading: '1. 我们收集的信息与设备权限',
            body: '我们收集您主动提供的账户信息（如商户名称、电子邮箱及可选联系电话），以及您扫描或上传的商业单据，包括供应商发票、收据、商品单价明细、账期及币种/税额数据。在移动端，相机和相册权限仅用于拍摄或选择发票图片进行扫描。可选的生物识别应用锁（面容 ID / 指纹）完全由您的设备操作系统在本地验证，绝不会上传至 BIM 服务器。',
          },
          {
            heading: '2. 我们如何使用您的数据',
            body: '您的数据仅用于提供 BIM 的核心功能：OCR 发票识别提取、iPhone、iPad、Android 及网页端门户跨设备云端同步、单价上涨检测、账期到期提醒、补货预测、PDF/CSV 导出以及客户支持服务。',
          },
          {
            heading: '3. 数据存储、本地缓存与安全',
            body: '所有数据均通过 HTTPS/TLS 加密传输，并在 Google Firebase（Firebase Authentication、Cloud Firestore 与 Firebase Storage）上加密存储。移动端敏感偏好设置与离线缓存均采用设备端加密存储保护。在您的账户有效期间，我们将为您保留发票记录与图像。',
          },
          {
            heading: '4. 绝不出售商户数据',
            body: '我们绝不会向第三方、广告商或竞争对手出售、出租或交易您的供应商名单、采购价格或发票记录。云存储与 OCR 处理提供商仅作为受保密义务约束的数据处理方运作。',
          },
          {
            heading: '5. Cookie 与浏览器会话存储',
            body: 'BIM 网页端门户仅使用运行服务所严格必需的 Cookie 与浏览器会话/本地存储，用于通过 Firebase 维持管理员与员工门户的登录认证会话、保存语言偏好（EN / 中文），以及通过 Paddle 保障订阅结账与账单会话安全。BIM 不使用广告或跨站追踪 Cookie。',
          },
          {
            heading: '6. 账户删除、计费与联系方式',
            body: '您可随时在移动端与网页端的“设置 > 删除账户与数据”中访问、导出或永久删除您的账户及所有云端记录（发票、收据图片、供应商记录、员工访问码与账户资料）。有效的 Apple App Store、Google Play 或 Paddle 订阅需在对应账单门户中单独取消。如有隐私问题，请联系 support@biminvoice.com 或 WhatsApp 1-876-370-5242。',
          },
        ],
      },
      terms: {
        title: '服务条款 (Terms of Service)',
        intro:
          'Business Invoice Manager（“BIM”）由 Ricardo Campbell（St. James, Jamaica）运营。在移动端或网页端下载、访问或使用 BIM，即表示您代表您本人及您所代表的商业实体同意遵守本服务条款。',
        clauses: [
          {
            heading: '1. 许可与允许的使用范围',
            body: 'BIM 授予您有限的、非排他性的、不可转让的许可，允许您在网页端（biminvoice.com）、iPhone、iPad 以及 Android 设备上使用本应用管理您内部批发或零售业务的发票、收据及供应商工作流。',
          },
          {
            heading: '2. 订阅、计费与取消方式',
            body: '付费套餐（Shop Pro 与 Wholesale & Multi-Store）可通过 Apple App Store、Google Play 或网页端授权经销商 Paddle.com（网页订单的记录商户，受 Paddle 买家条款 https://www.paddle.com/legal/buyer-terms 约束）购买。订阅将自动续费，直至您通过对应的账单门户（App Store、Google Play 或 Paddle）单独取消。删除 BIM 账户不会自动取消外部应用商店或支付平台上的订阅。',
          },
          {
            heading: '3. 扫描数据准确性与税务合规责任',
            body: '尽管 BIM 采用自动识别技术提取商品明细、总额及本地税额，您在依据该数据进行供应商付款、财务记账或当地税务申报前，仍需自行核对扫描结果。BIM 是一款效率工具，不构成法律或税务建议。',
          },
          {
            heading: '4. 账户与员工访问安全责任',
            body: '您有责任妥善保管您的登录凭据、设备密码、生物识别应用锁及员工访问码，并对获授权访问您商户工作区的员工所执行的所有操作负责。',
          },
          {
            heading: '5. 服务可用性与责任限制',
            body: '我们致力于提供高可用性与稳定的云端同步服务，但服务按“现状”及“可用”基础提供。在法律允许的最大范围内，Business Invoice Manager 及 Ricardo Campbell 不对任何间接、附带或后果性损害（包括利润损失或错失供应商折扣）承担责任。',
          },
          {
            heading: '6. 条款更新与运营方联系方式',
            body: '我们可能会不时更新本条款，并在本页面更新最后更新日期。Business Invoice Manager 由 Ricardo Campbell（St. James, Jamaica）运营。如有客服或法律相关疑问，请联系 support@biminvoice.com 或 WhatsApp 1-876-370-5242。',
          },
        ],
      },
    },
    modal: {
      signInTitle: '登录',
      registerTitle: '创建账户',
      signInSubtitle: '访问您的 BIM 门店账本。',
      registerSubtitle: '创建您的 BIM 门店账户。',
      signInTab: '登录',
      registerTab: '创建账户',
      storeNameLabel: '商店 / 公司名称',
      storeNamePlaceholder: '例如：热带之星超市',
      emailLabel: '邮箱',
      emailPlaceholder: 'name@yourstore.com',
      confirmEmailLabel: '确认邮箱',
      confirmEmailPlaceholder: '再次输入邮箱',
      emailMismatchError: '两次输入的邮箱地址不一致。',
      passwordLabel: '密码',
      passwordPlaceholder: '输入您的密码',
      confirmPasswordLabel: '确认密码',
      confirmPasswordPlaceholder: '再次输入密码',
      passwordMismatchError: '两次输入的密码不一致',
      passwordTooShortError: '密码长度至少需要 6 位字符',
      forgotPassword: '忘记密码？',
      submitSignIn: '登录',
      submitRegister: '创建账户',
      needAccountPrefix: '或',
      haveAccountPrefix: '或',
      switchToRegisterLink: '创建账户',
      switchToSignInLink: '返回登录',
      successTitle: '登录成功！',
      successBody: '您的 BIM 工作区已准备就绪。',
      closeBtn: '关闭',
      welcomeTitle: '账户创建成功！',
      welcomeSubtitle: '您的 BIM 门店账户已就绪，请下载手机应用开始扫描发票。',
      mobileRoleTitle: '手机端拍照扫单 · 网页端管账导出',
      mobileRoleDesc:
        '发票拍照扫描请在 BIM 手机应用中完成；网页端用于查看已同步记录、管理门店与员工设置以及下载 PDF/CSV 对账单。',
      continueToPortalBtn: '进入网页管理后台',
      storeLinksNote: '在手机或平板应用中直接使用刚注册的邮箱和密码登录即可。',
      portalBannerTitle: '使用 BIM 手机应用扫描发票',
      portalBannerDesc:
        '发票拍照扫描请在 iPhone、iPad 或 Android 版 BIM 手机应用中完成；本网页后台用于查看已同步记录、管理门店设置及导出 PDF/CSV 对账单。',
    },
    footer: {
      description:
        '商业发票管家 (BIM) 帮助批发和零售商户数字化管理供应商发票、追踪付款到期日并及时发现供应商涨价，从而保护利润空间。',
      linksTitle: '页面导航',
      copyright:
        '© 2026 Business Invoice Manager. 由 Ricardo Campbell 运营。付款与订单处理由我们的在线授权经销商及记录商户 Paddle.com 负责。',
    },
    portalLedger: {
      totalInvoicesLabel: '当前发票数',
      totalSavedInvoicesLabel: '已保存发票总数',
      showingFilteredSub: '当前显示 {shown} / {total}',
      paidTotalLabel: '已付总额',
      unpaidBalanceLabel: '未付余额',
      overduePayablesLabel: '逾期应付',
      overdueInvoicesSub: '{count} 张已逾期',
      dueNext7DaysLabel: '未来 7 天内到期',
      upcomingInvoicesSub: '{count} 张即将到期',
      topPayableSupplierLabel: '最大应付供应商',
      allSettledSub: '全部已结清',
      unpaidInvoicesSub: '{count} 张未付',
      itemsCountLabel: '商品明细',
      colSku: 'SKU',
      colDescription: '商品描述',
      colQty: '数量',
      colUnitPrice: '单价',
      colLineTotal: '小计',
      colDate: '日期',
      colInvoiceNo: '发票号',
      colStatus: '状态',
      colTotal: '金额',
      noLineItems: '此发票暂无商品明细记录。',
      divideTotalByQty: '按数量拆分单价',
      keepTotalRecalcUnitPrice: '保持小计并重算单价',
      possibleLineTotalInUnitPrice: '单价疑似误填为行小计',
      splitByQtyLabel: '按数量拆分',
      qtyPriceTotalMismatch: '数量 × 单价 ≠ 行小计',
      fixTotalBtn: '修正小计',
      setQtyToBtn: '将数量设为 {qty}',
      qbCsvBtn: 'QuickBooks CSV',
      unpostedQbFilter: '未过账至 QB',
      qbPostedBadge: '已过账 QB',
      markQbPostedBtn: '标记 QB',
      markPaidBtn: '标为已付',
      markUnpaidBtn: '标为未付',
      statusUpdateError: '云端更新付款状态失败，请重试。',
      editBtn: '编辑',
      viewInvoiceBtn: '查看发票',
      hideInvoiceBtn: '隐藏发票',
      noScanAvailable: '暂无扫描件',
      editModalTitle: '编辑发票记录',
      editSupplierLabel: '供应商名称',
      editInvoiceNoLabel: '发票号',
      editDateLabel: '发票日期',
      editStatusLabel: '付款状态',
      editLineItemsTitle: '商品明细',
      addItemBtn: '添加商品',
      removeItemBtn: '删除商品',
      itemDescPlaceholder: '商品名称或描述',
      recalculateBtn: '按明细重算总额',
      editSubtotalLabel: '小计',
      editTaxLabel: '税额',
      editTotalLabel: '发票总额',
      cancelBtn: '取消',
      saveChangesBtn: '保存至云端',
      savingChangesBtn: '保存中…',
      saveError: '保存发票修改至云端失败，请重试。',
      sortByLabel: '排序方式',
      sortDate: '发票日期',
      sortSupplier: '供应商',
      sortNewest: '最新优先',
      sortOldest: '最早优先',
      sortAZ: 'A–Z',
      sortZA: 'Z–A',
      exchangeRateLabel: '参考汇率',
      rotate: '旋转',
      rotate90: '顺时针旋转 90°',
    },
    portalTabs: {
      ledger: '发票账本',
      suppliers: '供应商管理',
      support: '支持',
    },
    portalSuppliers: {
      title: '供应商与应付账款',
      subtitle: '按供应商汇总应付余额、账期条款、联系方式及采购商品明细。',
      addSupplierBtn: '添加供应商',
      searchPlaceholder: '搜索供应商、类别、电话或编号…',
      filters: ['全部', '有欠款', '已逾期', '已结清'],
      sortOwing: '应付余额',
      sortTotal: '开票总额',
      sortInvoices: '发票数量',
      sortName: '供应商名称',
      totalSuppliersLabel: '供应商总数',
      totalInvoicedLabel: '开票总额',
      paidTotalLabel: '已付总额',
      amountOwingLabel: '应付总余额',
      unpaidCountLabel: '未付',
      invoicesCountLabel: '发票数',
      lastInvoiceLabel: '最近发票',
      creditTermsLabel: '账期',
      noCreditTerms: '设置账期',
      callBtn: '致电',
      whatsappBtn: 'WhatsApp',
      editBtn: '编辑',
      deleteBtn: '删除',
      confirmDelete: '确定删除该供应商资料？关联的发票记录仍将保留在账本中。',
      viewInvoicesBtn: '补货订购',
      hideInvoicesBtn: '收起详情',
      topItemsLabel: '采购商品汇总',
      invoicesTabLabel: '供应商发票',
      itemsOrderedCount: '采购次数',
      avgUnitPrice: '最近单价',
      totalSpent: '累计金额',
      noSuppliers: '没有符合当前搜索或筛选条件的供应商。',
      noSupplierInvoices: '该供应商暂无发票记录。',
      modalAddTitle: '添加供应商',
      modalEditTitle: '编辑供应商资料',
      fieldName: '供应商名称',
      fieldCategory: '业务类别',
      fieldPhone: '联系电话',
      fieldWhatsapp: 'WhatsApp 号码',
      fieldAccountCode: '客户编号',
      fieldCreditTerms: '账期条款',
      fieldNotes: '备注信息',
      notesPlaceholder: '送货时间、业务员、收款账号等…',
      saveBtn: '保存供应商',
      savingBtn: '保存中…',
      cancelBtn: '取消',
      saveError: '保存供应商资料至云端失败，请重试。',
      priceHikeAlertsLabel: '涨价提醒',
      priceHikeBadge: '涨价',
      priceHikeBannerTitle: '检测到商品单价上涨',
      prevPriceLabel: '原价',
      selectAllBtn: '全选',
      clearSelectionBtn: '清空',
      showPriceHikesOnlyBtn: '仅看涨价商品',
      orderQtyLabel: '订货数量',
      sendViaWhatsappBtn: '通过 WhatsApp 发送',
      checkStockBtn: '检查库存',
      lastOrderQtyLabel: '上次订货量',
      reorderForecastLabel: '补货预测',
      forecastPendingLabel: '待积累记录',
      forecastOverdueLabel: '已逾期 {days} 天',
      forecastOverdueSimpleLabel: '已逾期',
      forecastDueTodayLabel: '今日应补货',
      forecastDueInLabel: '{days} 天后补货',
      forecastDueSoonLabel: '即将补货',
      forecastStockedLabel: '库存充足',
      forecastNextLabel: '预计 {date}',
      forecastDormantLabel: '长期未订',
      forecastCadenceLabel: '约 {qty} / 每 {days} 天',
      dueBadgeShort: '{count} 待补',
      lastOrderedPrefix: '上次订购',
      supplierLogo: '供应商图标',
      uploadLogo: '上传图标',
      changeLogo: '更换图标',
      removeLogo: '移除图标',
      deleteLogo: '删除图标',
      suppliersWithBalanceLabel: '有欠款供应商',
      ofTotalSuppliersSub: '{count} / {total}',
      settledSuppliersSub: '{count} 家已结清',
      overdueSuppliersLabel: '逾期供应商',
      overdueInvoicesCountSub: '{count} 张已逾期发票',
      itemsReadyToReorderLabel: '待补货商品',
      acrossSuppliersSub: '涉及 {count} 家供应商',
      notRestockingBtn: '暂停补货',
      restockBtn: '恢复补货',
      notRestockingBadge: '已暂停补货',
      dismissAlertBtn: '忽略',
      dismissAllAlertsBtn: '全部忽略',
      acknowledgeBtn: '已知晓',
      creditTermsFullLabel: '账期条款',
      unpaidInvoicesLabel: '未付发票',
      whatsappRestockTemplate:
        '您好 {supplier}，我们希望补货以下商品：\n{items}\n\n请确认库存与配送时间，谢谢！',
      whatsappGreetingTemplate: '您好 {supplier}，想向您咨询一下订货事宜。',
    },
    batchUpload: {
      modalTitle: '批量上传与扫描发票',
      queueCount: '已选 {count} / 10 张发票',
      addMoreFiles: '添加文件',
      autoScanAll: '全部自动扫描',
      saveAllReady: '保存全部就绪 ({count})',
      savingProgress: '正在保存 {current} / {total}...',
      statusQueued: '等待中',
      statusScanning: '扫描中...',
      statusReady: '已就绪',
      statusFailed: '扫描失败',
      statusQuotaPaused: '额度已满',
      statusSaved: '已保存',
      retryBtn: '重试',
      enterManuallyBtn: '手动录入',
      removeBtn: '移除',
      quotaWarning:
        '本月剩余自动扫描额度：{remaining} 次。已暂停 {paused} 个文件，您可以手动录入或升级套餐后继续。',
      quotaExhausted:
        '本月自动扫描额度已用完（剩余 0 次）。您可以手动录入发票明细或升级套餐。',
      duplicateBadge: '疑似重复',
      priceHikeBadge: '▲ +{percent}% 涨价',
      summaryReady: '{ready} 项就绪',
      summarySaved: '{saved} 项已保存',
      emptySelectPrompt: '点击左侧队列中的任意发票，即可查看或修改明细。',
      dropMultiHint: '支持一次选择或拖放多张图片（JPG、PNG、HEIC）或 PDF 批量扫描',
      statusStaged: '待确认',
      qualityChecklistStep: '扫描前清晰度检查',
      qualityChecklistTitle: '所有发票是否平整、光线充足且清晰？',
      qualityChecklistDesc:
        '开始扫描前请先核对左侧队列中的每张图片。您可以移除或替换模糊的照片，避免浪费扫描额度。',
      qualityTipFlat: '单据平整、边缘完整无裁切',
      qualityTipLighting: '光线均匀，无明显反光或阴影',
      qualityTipLegible: '供应商名称、商品明细与总金额清晰可读',
      chooseMethodLabel: '选择录入方式',
      autoScanSub: '将消耗 {needed} 次扫描 · 本月剩余 {remaining} 次',
      manualEntryAll: '手动录入',
      manualEntrySub: '不限次数 · 消耗 0 次扫描',
      swapFileBtn: '替换文件',
      batchCapNotice:
        '每批最多上传 10 张发票——仅前 10 个文件已加入队列。',
      batchAddCapNotice:
        '每批最多上传 10 张发票——已补充添加 {added} 个文件，达到 10 张上限。',
      batchAtLimitLabel: '已达 10 张上限',
      qualityYesBtn: '是',
      qualityNoBtn: '否',
      qualityNoWarning:
        '请在左侧替换或移除模糊、光线不足或裁剪不全的发票图片，然后选择「是」继续。',
      autoScanSingleBtn: '自动扫描此项',
    },
  },
};
