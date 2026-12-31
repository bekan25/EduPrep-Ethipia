import type { Language } from '../shared/types.ts';

export interface TranslationStrings {
  brand: string;
  tagline: string;
  nav: {
    features: string;
    subjects: string;
    examEngine: string;
    languages: string;
    dashboard: string;
    learn: string;
    questions: string;
    exams: string;
    analytics: string;
    planner: string;
    tutor: string;
    resources: string;
    community: string;
    teacher: string;
    admin: string;
    settings: string;
  };
  auth: {
    signIn: string;
    getStarted: string;
    signOut: string;
    signingIn: string;
    googleNote: string;
    authError: string;
  };
  landing: {
    heroTitle: string;
    heroSubtitle: string;
    primaryCta: string;
    secondaryCta: string;
    disclaimer: string;
    metricSubjects: string;
    metricLanguages: string;
    metricModes: string;
    metricOffline: string;
    sectionFeaturesTitle: string;
    sectionFeaturesDesc: string;
    sectionCbtTitle: string;
    sectionCbtDesc: string;
    sectionSubjectsTitle: string;
    sectionSubjectsDesc: string;
    footerNote: string;
  };
  common: {
    save: string;
    saved: string;
    cancel: string;
    delete: string;
    edit: string;
    add: string;
    search: string;
    filter: string;
    all: string;
    loading: string;
    close: string;
    submit: string;
    next: string;
    previous: string;
    reset: string;
    completed: string;
    pending: string;
    verified: string;
    published: string;
    draft: string;
    translationUnavailable: string;
    showingFallback: string;
    bookmark: string;
    bookmarked: string;
    download: string;
    lightMode: string;
    darkMode: string;
    installApp: string;
    offlineBanner: string;
    noResults: string;
  };
  dashboard: {
    welcome: string;
    subtitle: string;
    continueLearning: string;
    startMockExam: string;
    askTutor: string;
    avgScore: string;
    examsTaken: string;
    studyStreak: string;
    pointsEarned: string;
    recentAttempts: string;
    upcomingTasks: string;
    noAttempts: string;
    noTasks: string;
    recommendedFocus: string;
  };
  exam: {
    mockTitle: string;
    questionOf: string;
    answered: string;
    markForReview: string;
    submitExam: string;
    confirmTitle: string;
    confirmUnanswered: string;
    confirmBody: string;
    confirmSubmit: string;
    keepWorking: string;
    startExam: string;
    instructionsTitle: string;
    markingScheme: string;
    standardScheme: string;
    negativeScheme: string;
    timeRemaining: string;
    timeExpired: string;
    resultTitle: string;
    totalScore: string;
    correct: string;
    incorrect: string;
    unanswered: string;
    timeSpent: string;
    topicBreakdown: string;
    reviewExplanations: string;
    backToExams: string;
    languageDisabledHint: string;
  };
  planner: {
    title: string;
    subtitle: string;
    addSession: string;
    countdownLabel: string;
    daysLeft: string;
    goalHours: string;
    sessionTitle: string;
    minutes: string;
    priority: string;
  };
  tutor: {
    title: string;
    subtitle: string;
    placeholder: string;
    send: string;
    clearChat: string;
    disclaimer: string;
    quickPrompts: string[];
  };
  teacher: {
    title: string;
    subtitle: string;
    createQuestion: string;
    createLesson: string;
    reviewQueue: string;
  };
  admin: {
    title: string;
    subtitle: string;
    seedDatabase: string;
    users: string;
    auditLogs: string;
    overview: string;
  };
}

export const TRANSLATIONS: Record<Language, TranslationStrings> = {
  en: {
    brand: 'EduPrep Ethiopia',
    tagline: 'Grade 12 Entrance Exam Preparation',
    nav: {
      features: 'Features',
      subjects: 'Subjects',
      examEngine: 'CBT Exams',
      languages: 'Languages',
      dashboard: 'Dashboard',
      learn: 'Subjects & LMS',
      questions: 'Question Bank',
      exams: 'Mock Exams',
      analytics: 'Analytics',
      planner: 'Study Planner',
      tutor: 'AI Tutor',
      resources: 'Resources',
      community: 'Rankings',
      teacher: 'Teacher Studio',
      admin: 'Admin Console',
      settings: 'Settings',
    },
    auth: {
      signIn: 'Sign In',
      getStarted: 'Start Preparing',
      signOut: 'Sign Out',
      signingIn: 'Signing in...',
      googleNote: 'Sign in with your Google account to save progress across devices.',
      authError: 'Sign-in could not be completed. Please try again.',
    },
    landing: {
      heroTitle: "Focused preparation for Ethiopia's Grade 12 entrance exams",
      heroSubtitle:
        'Study structured subjects, practice verified learning questions, take timed computer-based mock exams, and learn with multilingual AI tutoring.',
      primaryCta: 'Open Learning Platform',
      secondaryCta: 'Explore Subjects',
      disclaimer: 'Independent practice platform. Practice items are original educational material, not official government exam papers.',
      metricSubjects: '9 Core Subjects',
      metricLanguages: '3 Languages (OM · AM · EN)',
      metricModes: 'Timed CBT Simulation',
      metricOffline: 'Low-Bandwidth Ready',
      sectionFeaturesTitle: 'Built for disciplined exam readiness',
      sectionFeaturesDesc:
        'Every workflow keeps students moving from concept review to timed testing and targeted revision.',
      sectionCbtTitle: 'Realistic computer-based testing',
      sectionCbtDesc:
        'Server-owned countdown timers, automatic answer saving, mark-for-review navigation, and detailed topic-level grading give students authentic exam discipline.',
      sectionSubjectsTitle: 'Natural & Social Science pathways',
      sectionSubjectsDesc:
        'Explore chapter summaries, formulas, definitions, and clearly labeled multilingual practice items across both academic streams.',
      footerNote: 'EduPrep Ethiopia · Independent Grade 12 study & CBT preparation ecosystem.',
    },
    common: {
      save: 'Save',
      saved: 'Saved',
      cancel: 'Cancel',
      delete: 'Delete',
      edit: 'Edit',
      add: 'Add',
      search: 'Search',
      filter: 'Filter',
      all: 'All',
      loading: 'Loading...',
      close: 'Close',
      submit: 'Submit',
      next: 'Next',
      previous: 'Previous',
      reset: 'Reset',
      completed: 'Completed',
      pending: 'Pending Review',
      verified: 'Verified',
      published: 'Published',
      draft: 'Draft',
      translationUnavailable: 'Translation unavailable',
      showingFallback: 'Showing English (approved translation pending)',
      bookmark: 'Save question',
      bookmarked: 'Saved',
      download: 'Download notes',
      lightMode: 'Light mode',
      darkMode: 'Dark mode',
      installApp: 'Install App',
      offlineBanner: 'Offline mode — showing cached materials. Reconnect to submit exams or ask the AI tutor.',
      noResults: 'No matching items found.',
    },
    dashboard: {
      welcome: 'Welcome back',
      subtitle: 'Track your Grade 12 preparation progress across subjects and mock exams.',
      continueLearning: 'Continue Learning',
      startMockExam: 'Start Mock Exam',
      askTutor: 'Ask AI Tutor',
      avgScore: 'Average Score',
      examsTaken: 'Exams Completed',
      studyStreak: 'Study Streak',
      pointsEarned: 'Learning Points',
      recentAttempts: 'Recent Examination Results',
      upcomingTasks: 'Upcoming Study Sessions',
      noAttempts: 'No exams completed yet. Take a short mock exam to see topic insights.',
      noTasks: 'No study sessions scheduled yet. Add your first focus block.',
      recommendedFocus: 'Recommended Focus',
    },
    exam: {
      mockTitle: 'Computer-Based Examination',
      questionOf: 'Question {current} of {total}',
      answered: '{count} answered',
      markForReview: 'Mark for review',
      submitExam: 'Submit examination',
      confirmTitle: 'Submit examination?',
      confirmUnanswered: '{count} question(s) are still unanswered.',
      confirmBody: 'Once submitted, your answers are locked and graded by the server.',
      confirmSubmit: 'Confirm submission',
      keepWorking: 'Return to exam',
      startExam: 'Start timed exam',
      instructionsTitle: 'Examination instructions',
      markingScheme: 'Marking scheme',
      standardScheme: 'Standard (+1 correct, 0 wrong)',
      negativeScheme: 'Strict (+1 correct, -0.25 wrong)',
      timeRemaining: 'Time remaining',
      timeExpired: 'Time has expired — submitting your saved answers automatically.',
      resultTitle: 'Examination Result',
      totalScore: 'Total Score',
      correct: 'Correct',
      incorrect: 'Incorrect',
      unanswered: 'Unanswered',
      timeSpent: 'Time Spent',
      topicBreakdown: 'Topic Performance',
      reviewExplanations: 'Review Answers & Explanations',
      backToExams: 'Back to Exam Center',
      languageDisabledHint: 'Language buttons are enabled only when an approved equivalent translation exists.',
    },
    planner: {
      title: 'Smart Study Planner',
      subtitle: 'Organize daily sessions, set weekly targets, and track exam countdown goals.',
      addSession: 'Add Study Session',
      countdownLabel: 'Target Exam Countdown',
      daysLeft: 'days left',
      goalHours: 'Weekly Target',
      sessionTitle: 'Session topic or goal',
      minutes: 'Duration (min)',
      priority: 'Priority',
    },
    tutor: {
      title: 'AI Academic Tutor',
      subtitle: 'Ask step-by-step questions in Afaan Oromoo, Amharic, or English.',
      placeholder: 'Ask a math problem, physics concept, or request a revision summary...',
      send: 'Send',
      clearChat: 'Clear chat',
      disclaimer: 'AI-generated study support. Always verify formulas and official exam rules against approved textbooks.',
      quickPrompts: [
        'Explain projectile motion formulas step by step',
        'Solve 2x² - 5x - 3 = 0 by factoring',
        'Summarize Hardy-Weinberg equilibrium conditions',
        'Compare expenditure vs income GDP approaches',
      ],
    },
    teacher: {
      title: 'Teacher Content Studio',
      subtitle: 'Author multilingual lessons and practice questions for student revision.',
      createQuestion: 'Add Question',
      createLesson: 'Add Lesson',
      reviewQueue: 'Question Bank Management',
    },
    admin: {
      title: 'Administrator Console',
      subtitle: 'Oversee platform records, review content quality, manage user roles, and inspect audit logs.',
      seedDatabase: 'Seed Initial Curriculum',
      users: 'Users & Roles',
      auditLogs: 'Audit Logs',
      overview: 'Overview',
    },
  },
  om: {
    brand: 'EduPrep Ethiopia',
    tagline: 'Qophii Qormaata Seensa Yuunivarsiitii Kutaa 12',
    nav: {
      features: 'Amaloota',
      subjects: 'Gosa Barnootaa',
      examEngine: 'Qormaata CBT',
      languages: 'Afaanota',
      dashboard: 'Daashboordii',
      learn: 'Barnoota & LMS',
      questions: 'Kuusaa Gaaffilee',
      exams: 'Qormaata Fakkeessaa',
      analytics: 'Xiinxala',
      planner: 'Karoora Qo’annoo',
      tutor: 'Gargaaraa AI',
      resources: 'Qabeenya',
      community: 'Sadarkaa',
      teacher: 'Barsiisaa',
      admin: 'Bulchiinsa',
      settings: 'Qindaa’ina',
    },
    auth: {
      signIn: 'Seeni',
      getStarted: 'Qophii Jalqabi',
      signOut: 'Bahi',
      signingIn: 'Seenaa jira...',
      googleNote: 'Adeemsa keessan kuusuuf akkawuntii Google keessaniin seenaa.',
      authError: 'Seenuun hin milkoofne. Maaloo irra deebi’aa yaalaa.',
    },
    landing: {
      heroTitle: 'Qophii qormaata seensa yuunivarsiitii kutaa 12 qindaa’aa',
      heroSubtitle:
        'Afaan Oromoo, Amaariffa fi Ingiliffaan barnoota qindaa’aa qo’adhaa, gaaffilee mirkanaa’an shaakalaa, qormaata fakkeessaa CBT sa’aatii qabu fudhadhaa.',
      primaryCta: 'Bakkee Barnootaa Bani',
      secondaryCta: 'Gosa Barnootaa Ilaali',
      disclaimer: 'Waltajjii shaakalaa walaba. Gaaffileen kunniin shaakala barnootaa malee waraqaa qormaata mootummaa miti.',
      metricSubjects: 'Gosa Barnootaa 9',
      metricLanguages: 'Afaan 3 (OM · AM · EN)',
      metricModes: 'Qormaata CBT Sa’aatii Qabu',
      metricOffline: 'Interneetii Dadhabaa irratti ni hojjata',
      sectionFeaturesTitle: 'Qophii qormaataa amansiisaaf ijaarame',
      sectionFeaturesDesc: 'Barattoonni yaada qo’achuurraa gara shaakala sa’aatii qabuutti akka cehan ni gargaara.',
      sectionCbtTitle: 'Qormaata kompiitaraan qophaa’e dhugaa fakkaatu',
      sectionCbtDesc: 'Sa’aatii sarvariin to’atamu, deebii ofumaan kuusuu, mallattoo irra-deebii fi bu’aa mata-dureedhaan qoodame.',
      sectionSubjectsTitle: 'Kallattii Saayinsii Uumamaa fi Hawaasaa',
      sectionSubjectsDesc: 'Cuunfaa boqonnaa, foormulaa, hiika fi gaaffilee afaan sadiin qophaa’an argadhaa.',
      footerNote: 'EduPrep Ethiopia · Waltajjii qophii qormaata kutaa 12 walaba.',
    },
    common: {
      save: 'Kuusi',
      saved: 'Kuufameera',
      cancel: 'Haqi',
      delete: 'Balleessi',
      edit: 'Gulaali',
      add: 'Dabali',
      search: 'Barbaadi',
      filter: 'Calali',
      all: 'Hunda',
      loading: 'Fe’aa jira...',
      close: 'Cufi',
      submit: 'Ergi',
      next: 'Itti aanu',
      previous: 'Kan duraa',
      reset: 'Irra deebi’i',
      completed: 'Xumurameera',
      pending: 'Mirkaneessa eega',
      verified: 'Mirkanaa’era',
      published: 'Maxxanfameera',
      draft: 'Wixinee',
      translationUnavailable: 'Hiikni hin argamne',
      showingFallback: 'Ingiliffaan agarsiifamaa jira (hiikni hin mirkanoofne)',
      bookmark: 'Gaaffii kuusi',
      bookmarked: 'Kuufameera',
      download: 'Yaadannoo buusi',
      lightMode: 'Ifaa',
      darkMode: 'Dukkana',
      installApp: 'Appii Fe’i',
      offlineBanner: 'Haala offline — qabeenya kuufame fayyadamaa jira. Qormaata erguuf ykn AI gaafachuuf wal-qunnami.',
      noResults: 'Wanti walfakkaatu hin argamne.',
    },
    dashboard: {
      welcome: 'Baga nagaan deebitan',
      subtitle: 'Adeemsa qophii qormaata kutaa 12 keessanii hordofaa.',
      continueLearning: 'Qo’annoo Itti Fufi',
      startMockExam: 'Qormaata Fakkeessaa Jalqabi',
      askTutor: 'Gargaaraa AI Gaafadhu',
      avgScore: 'Qabxii Giddu-galeessaa',
      examsTaken: 'Qormaata Xumurame',
      studyStreak: 'Walitti-aansee Qo’annoo',
      pointsEarned: 'Qabxii Barnootaa',
      recentAttempts: 'Bu’aa Qormaata Dhihoo',
      upcomingTasks: 'Sagantaa Qo’annoo Itti Aanu',
      noAttempts: 'Hanga ammaatti qormaanni hin xumuramne.',
      noTasks: 'Karoorri qo’annoo hin galmaa’ine.',
      recommendedFocus: 'Xiyyeeffannoo Gorfamu',
    },
    exam: {
      mockTitle: 'Qormaata Kompiitaraan',
      questionOf: 'Gaaffii {current} / {total}',
      answered: '{count} deebi’ame',
      markForReview: 'Irra-deebiif mallatteessi',
      submitExam: 'Qormaata ergi',
      confirmTitle: 'Qormaata erguu barbaaddaa?',
      confirmUnanswered: 'Gaaffileen {count} hin deebi’amne.',
      confirmBody: 'Erga ergitee booda deebiin kee cufamee sarvariin qoratama.',
      confirmSubmit: 'Erguu mirkaneessi',
      keepWorking: 'Gara qormaataatti deebi’i',
      startExam: 'Qormaata jalqabi',
      instructionsTitle: 'Qajeelfama qormaataa',
      markingScheme: 'Seera qabxii kennuu',
      standardScheme: 'Idilee (+1 sirrii, 0 dogoggora)',
      negativeScheme: 'Cimaa (+1 sirrii, -0.25 dogoggora)',
      timeRemaining: 'Yeroo hafe',
      timeExpired: 'Yeroon dhumateera — deebiin kee ofumaan ergamaa jira.',
      resultTitle: 'Bu’aa Qormaataa',
      totalScore: 'Qabxii Waliigalaa',
      correct: 'Sirrii',
      incorrect: 'Dogoggora',
      unanswered: 'Hin deebi’amne',
      timeSpent: 'Yeroo fudhate',
      topicBreakdown: 'Raawwii Mata-dureedhaan',
      reviewExplanations: 'Deebii fi Ibsa Ilaali',
      backToExams: 'Gara Qormaataatti Deebi’i',
      languageDisabledHint: 'Qabduun afaanii kan banamu hiikni mirkanaa’e yoo jiraate qofa.',
    },
    planner: {
      title: 'Karoora Qo’annoo',
      subtitle: 'Sagantaa guyyaa fi torbanii qindeeffadhaa.',
      addSession: 'Sagantaa Dabali',
      countdownLabel: 'Yeroo Qormaataatti Hafe',
      daysLeft: 'guyyaa hafe',
      goalHours: 'Galma Torbanii',
      sessionTitle: 'Mata-duree ykn galma',
      minutes: 'Turtee (daqiiqaa)',
      priority: 'Dursa',
    },
    tutor: {
      title: 'Gargaaraa Barnootaa AI',
      subtitle: 'Afaan Oromoo, Amaariffa ykn Ingiliffaan gaafadhaa.',
      placeholder: 'Gaaffii herregaa, fiiziksii ykn cuunfaa barnootaa gaafadhaa...',
      send: 'Ergi',
      clearChat: 'Haasaa haqi',
      disclaimer: 'Gargaarsa barnootaa AI. Foormulaa fi qajeelfama barnootaa kitaabaan mirkaneessaa.',
      quickPrompts: [
        'Foormulaa sochii darbataa tarkaanfii tarkaanfiin ibsi',
        '2x² - 5x - 3 = 0 fakkii/factoring tiin furi',
        'Haalota madaallii Hardy-Weinberg cuunfi',
        'Kallattii GDP shallaguu lamaan wal-bira qabi',
      ],
    },
    teacher: {
      title: 'Bakkee Qophii Barsiisaa',
      subtitle: 'Barnootaa fi gaaffilee afaan sadiin qopheessaa.',
      createQuestion: 'Gaaffii Dabali',
      createLesson: 'Barnoota Dabali',
      reviewQueue: 'Bulchiinsa Kuusaa Gaaffilee',
    },
    admin: {
      title: 'Kutaa Bulchiinsa',
      subtitle: 'Qulqullina qabiyyee, gahee fayyadamaa fi galmeewwan to’adhaa.',
      seedDatabase: 'Barnoota Jalqabaa Galchi',
      users: 'Fayyadamtoota & Gahee',
      auditLogs: 'Galmee Hordoffii',
      overview: 'Cuunfaa',
    },
  },
  am: {
    brand: 'EduPrep Ethiopia',
    tagline: 'የ12ኛ ክፍል የዩኒቨርሲቲ መግቢያ ፈተና ዝግጅት',
    nav: {
      features: 'ባህሪያት',
      subjects: 'ትምህርቶች',
      examEngine: 'CBT ፈተና',
      languages: 'ቋንቋዎች',
      dashboard: 'ዳሽቦርድ',
      learn: 'ትምህርቶች እና LMS',
      questions: 'የጥያቄ ባንክ',
      exams: 'ሞክ ፈተናዎች',
      analytics: 'ትንታኔ',
      planner: 'የጥናት እቅድ',
      tutor: 'AI አስተማሪ',
      resources: 'ግብዓቶች',
      community: 'ደረጃዎች',
      teacher: 'መምህር ስቱዲዮ',
      admin: 'አስተዳደር',
      settings: 'ቅንብሮች',
    },
    auth: {
      signIn: 'ግባ',
      getStarted: 'ዝግጅት ጀምር',
      signOut: 'ውጣ',
      signingIn: 'በመግባት ላይ...',
      googleNote: 'እድገትዎን ለማስቀመጥ በGoogle መለያዎ ይግቡ።',
      authError: 'መግባት አልተቻለም። እባክዎ እንደገና ይሞክሩ።',
    },
    landing: {
      heroTitle: 'ለኢትዮጵያ የ12ኛ ክፍል መግቢያ ፈተና የተደራጀ ዝግጅት',
      heroSubtitle:
        'በአፋን ኦሮሞ፣ በአማርኛ እና በእንግሊዝኛ ትምህርቶችን ያጥኑ፣ ጥያቄዎችን ይለማመዱ፣ በሰዓት የተገደቡ CBT ሞክ ፈተናዎችን ይውሰዱ እና ከAI አስተማሪ ጋር ይማሩ።',
      primaryCta: 'መድረኩን ክፈት',
      secondaryCta: 'ትምህርቶችን እይ',
      disclaimer: 'ነፃ የልምምድ መድረክ። ጥያቄዎቹ የልምምድ ትምህርታዊ ይዘቶች እንጂ ይፋዊ የመንግስት ፈተናዎች አይደሉም።',
      metricSubjects: '9 ዋና ትምህርቶች',
      metricLanguages: '3 ቋንቋዎች (OM · AM · EN)',
      metricModes: 'በሰዓት የተገደበ CBT ፈተና',
      metricOffline: 'ለዝቅተኛ ኢንተርኔት የተመቸ',
      sectionFeaturesTitle: 'ለውጤታማ የፈተና ዝግጅት የተገነባ',
      sectionFeaturesDesc: 'ከጽንሰ-ሀሳብ ጥናት ወደ ጊዜ የተገደበ ፈተና እና ትኩረት ያደረገ ክለሳ ይመራል።',
      sectionCbtTitle: 'እውነተኛ የኮምፒውተር ፈተና ልምድ',
      sectionCbtDesc: 'በሰርቨር የሚቆጠር ሰዓት፣ ራስ-ሰር መልስ ማስቀመጫ እና በርዕስ የተከፋፈለ ውጤት።',
      sectionSubjectsTitle: 'የተፈጥሮ እና የማህበራዊ ሳይንስ መስኮች',
      sectionSubjectsDesc: 'የምዕራፍ ማጠቃለያዎች፣ ቀመሮች እና በሶስት ቋንቋዎች የተዘጋጁ የልምምድ ጥያቄዎች።',
      footerNote: 'EduPrep Ethiopia · ነፃ የ12ኛ ክፍል የጥናት እና ፈተና ዝግጅት መድረክ።',
    },
    common: {
      save: 'አስቀምጥ',
      saved: 'ተቀምጧል',
      cancel: 'ሰርዝ',
      delete: 'አጥፋ',
      edit: 'አርትዕ',
      add: 'ጨምር',
      search: 'ፈልግ',
      filter: 'አጣራ',
      all: 'ሁሉም',
      loading: 'በመጫን ላይ...',
      close: 'ዝጋ',
      submit: 'አስገባ',
      next: 'ቀጣይ',
      previous: 'ቀዳሚ',
      reset: 'ዳግም ጀምር',
      completed: 'ተጠናቋል',
      pending: 'ግምገማ ይጠብቃል',
      verified: 'ተረጋግጧል',
      published: 'ታትሟል',
      draft: 'ረቂቅ',
      translationUnavailable: 'ትርጉም አልተገኘም',
      showingFallback: 'በእንግሊዝኛ እየታየ ነው (የተረጋገጠ ትርጉም የለም)',
      bookmark: 'ጥያቄ አስቀምጥ',
      bookmarked: 'ተቀምጧል',
      download: 'ማስታወሻ አውርድ',
      lightMode: 'ብርሃን ገጽታ',
      darkMode: 'ጨለማ ገጽታ',
      installApp: 'መተግበሪያ ጫን',
      offlineBanner: 'ከመስመር ውጭ ሁኔታ — የተቀመጡ ትምህርቶች እየታዩ ነው።',
      noResults: 'ምንም ውጤት አልተገኘም።',
    },
    dashboard: {
      welcome: 'እንኳን በደህና ተመለሱ',
      subtitle: 'የ12ኛ ክፍል ዝግጅት እድገትዎን ይከታተሉ።',
      continueLearning: 'ጥናት ቀጥል',
      startMockExam: 'ሞክ ፈተና ጀምር',
      askTutor: 'AI አስተማሪ ጠይቅ',
      avgScore: 'አማካይ ውጤት',
      examsTaken: 'የተጠናቀቁ ፈተናዎች',
      studyStreak: 'ተከታታይ ጥናት',
      pointsEarned: 'የትምህርት ነጥቦች',
      recentAttempts: 'የቅርብ ጊዜ ፈተና ውጤቶች',
      upcomingTasks: 'ቀጣይ የጥናት ክፍለ ጊዜዎች',
      noAttempts: 'እስካሁን የተጠናቀቀ ፈተና የለም።',
      noTasks: 'ምንም የጥናት እቅድ አልተመዘገበም።',
      recommendedFocus: 'የሚመከር ትኩረት',
    },
    exam: {
      mockTitle: 'የኮምፒውተር ፈተና (CBT)',
      questionOf: 'ጥያቄ {current} ከ {total}',
      answered: '{count} ተመልሷል',
      markForReview: 'ለክለሳ ምልክት አድርግ',
      submitExam: 'ፈተናውን አስገባ',
      confirmTitle: 'ፈተናውን ማስገባት ይፈልጋሉ?',
      confirmUnanswered: '{count} ጥያቄ(ዎች) አልተመለሱም።',
      confirmBody: 'ካስገቡ በኋላ መልሶችዎ ተቆልፈው በሰርቨር ይታረማሉ።',
      confirmSubmit: 'ማስገባትን አረጋግጥ',
      keepWorking: 'ወደ ፈተናው ተመለስ',
      startExam: 'ፈተና ጀምር',
      instructionsTitle: 'የፈተና መመሪያዎች',
      markingScheme: 'የነጥብ አሰጣጥ',
      standardScheme: 'መደበኛ (+1 ትክክል፣ 0 ስህተት)',
      negativeScheme: 'ጥብቅ (+1 ትክክል፣ -0.25 ስህተት)',
      timeRemaining: 'የቀረ ጊዜ',
      timeExpired: 'ጊዜው አልቋል — መልሶችዎ በራስ-ሰር እየገቡ ነው።',
      resultTitle: 'የፈተና ውጤት',
      totalScore: 'ጠቅላላ ውጤት',
      correct: 'ትክክል',
      incorrect: 'ስህተት',
      unanswered: 'ያልተመለሰ',
      timeSpent: 'የወሰደው ጊዜ',
      topicBreakdown: 'በርዕስ የተከፋፈለ ውጤት',
      reviewExplanations: 'መልሶችን እና ማብራሪያዎችን እይ',
      backToExams: 'ወደ ፈተና ማዕከል ተመለስ',
      languageDisabledHint: 'የቋንቋ አዝራሮች የሚከፈቱት የተረጋገጠ ትርጉም ሲኖር ብቻ ነው።',
    },
    planner: {
      title: 'ብልህ የጥናት እቅድ',
      subtitle: 'የዕለት እና የሳምንት የጥናት ጊዜዎን ያደራጁ።',
      addSession: 'ክፍለ ጊዜ ጨምር',
      countdownLabel: 'እስከ ፈተናው የቀረ ጊዜ',
      daysLeft: 'ቀናት ቀርተዋል',
      goalHours: 'የሳምንት ግብ',
      sessionTitle: 'የጥናት ርዕስ ወይም ግብ',
      minutes: 'ቆይታ (ደቂቃ)',
      priority: 'ቅድሚያ',
    },
    tutor: {
      title: 'AI የትምህርት አስተማሪ',
      subtitle: 'በአፋን ኦሮሞ፣ በአማርኛ ወይም በእንግሊዝኛ ይጠይቁ።',
      placeholder: 'የሂሳብ፣ የፊዚክስ ጥያቄ ወይም ማጠቃለያ ይጠይቁ...',
      send: 'ላክ',
      clearChat: 'ውይይት አጽዳ',
      disclaimer: 'በAI የተዘጋጀ የጥናት እገዛ። ቀመሮችን ከመማሪያ መጽሐፍት ጋር ያረጋግጡ።',
      quickPrompts: [
        'የፕሮጀክታይል እንቅስቃሴ ቀመሮችን ደረጃ በደረጃ አብራራ',
        '2x² - 5x - 3 = 0 ን በፋክተሪንግ ፍታ',
        'የሃርዲ-ዋይንበርግ ሚዛን ሁኔታዎችን አጠቃል',
        'የGDP መለኪያ ዘዴዎችን አነጻጽር',
      ],
    },
    teacher: {
      title: 'የመምህር ይዘት ስቱዲዮ',
      subtitle: 'በሶስት ቋንቋዎች ትምህርቶችን እና የልምምድ ጥያቄዎችን ይፍጠሩ።',
      createQuestion: 'ጥያቄ ጨምር',
      createLesson: 'ትምህርት ጨምር',
      reviewQueue: 'የጥያቄ ባንክ አስተዳደር',
    },
    admin: {
      title: 'የአስተዳዳሪ ኮንሶል',
      subtitle: 'የተጠቃሚ ሚናዎችን፣ ይዘቶችን እና የኦዲት መዝገቦችን ያስተዳድሩ።',
      seedDatabase: 'የመጀመሪያ ስርዓተ ትምህርት ጫን',
      users: 'ተጠቃሚዎች እና ሚናዎች',
      auditLogs: 'የኦዲት መዝገቦች',
      overview: 'አጠቃላይ እይታ',
    },
  },
};

export const LANGUAGE_LABELS: Record<Language, { short: string; native: string }> = {
  om: { short: 'OM', native: 'Afaan Oromoo' },
  am: { short: 'AM', native: 'አማርኛ' },
  en: { short: 'EN', native: 'English' },
};
