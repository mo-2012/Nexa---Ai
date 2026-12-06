"use strict";
const STRINGS = {
 en: {fallback:"Fallback provider",fallbackHint:"Used when the main provider is busy or unreachable. Your message and recent history are then sent to this provider too.",baseUrl:"Base URL",modelName:"Model",apiKey:"API key",keyKeep:"API key (saved; leave empty to keep it)",removeFallback:"Remove fallback",invalid_provider:"Use an https address, a model ID without spaces, and a full API key.",not_writable:"The server could not write the settings file.",forbidden:"Only the owner can do this.",ask:"Ask NEXA anything",askBtn:"Ask",history:"History",emptyTitle:"What should we work on?",s1:"Explain a topic simply",s2:"Help me plan a project",s3:"Review some code",p1:"Explain this topic in simple terms: ",p2:"Help me make a step-by-step plan for: ",p3:"Review this code and suggest improvements:\n",account:"Account",appearance:"Appearance",data:"Your data",signinHint:"Sign in to continue.",hint:"Enter to send, Shift+Enter for a new line",tagline:"Intelligence That Grows With You.",login:"Sign in",register:"Create account",email:"Email",password:"Password",name:"Name",home:"Home",chat:"Chat",settings:"Settings",logout:"Sign out",welcome:"Welcome",recent:"Recent conversations",none:"Nothing here yet.",provider:"AI provider",notConfigured:"Not configured",configured:"Configured (not live-checked)",status:"Usage",conversations:"Conversations",messages:"Messages",today:"AI requests today",errors:"Errors today",tokens:"Tokens this month (as reported by provider)",newChat:"New conversation",search:"Search history",type:"Write a message",send:"Send",copy:"Copy",copied:"Copied",del:"Delete",confirmDel:"Delete this conversation?",retry:"Retry reply",edit:"Edit and resend",thinking:"Waiting for the provider…",privacy:"Messages you send, plus recent history from that conversation, are sent to the configured AI provider.",language:"Language",theme:"Theme",system:"System",light:"Light",dark:"Dark",changePw:"Change password",current:"Current password",newPw:"New password (10+ characters)",save:"Save",saved:"Saved",export:"Export my data (JSON)",later:"Workspace features, research, code assistance, sharing, voice, files and developer API are enabled.",
  bad_credentials:"Wrong email or password.",rate_limited:"Too many attempts. Wait and try again.",weak_password:"Password must be 10–72 characters.",invalid_email:"Invalid email.",invalid_name:"Invalid name.",email_taken:"Email already registered.",invalid_message:"Message is empty or over 8000 characters.",no_provider:"No AI provider is configured. Configure it in Supabase Edge Function secrets.",bad_csrf:"Session expired. Reload the page.",unauthenticated:"Please sign in again.",generic:"Something went wrong."},
 ar: {fallback:"المزوّد الاحتياطي",fallbackHint:"يُستخدم عندما يكون المزوّد الأساسي مشغولاً أو لا يمكن الوصول إليه. تُرسل إليه رسالتك والسجل الأخير.",baseUrl:"عنوان API",modelName:"الموديل",apiKey:"مفتاح API",keyKeep:"مفتاح API (محفوظ، اتركه فارغاً للإبقاء عليه)",removeFallback:"حذف المزوّد الاحتياطي",invalid_provider:"استخدم عنوان https ومعرّف موديل بدون مسافات ومفتاحاً كاملاً.",not_writable:"تعذّر على السيرفر حفظ ملف الإعدادات.",forbidden:"هذا متاح للمالك فقط.",ask:"اسأل NEXA أي شيء",askBtn:"اسأل",history:"السجل",emptyTitle:"على ماذا نعمل اليوم؟",s1:"اشرح لي موضوعاً ببساطة",s2:"ساعدني في تخطيط مشروع",s3:"راجع بعض الكود",p1:"اشرح هذا الموضوع ببساطة: ",p2:"ساعدني في وضع خطة خطوة بخطوة لـ: ",p3:"راجع هذا الكود واقترح تحسينات:\n",account:"الحساب",appearance:"المظهر",data:"بياناتك",signinHint:"سجّل الدخول للمتابعة.",hint:"Enter للإرسال و Shift+Enter لسطر جديد",tagline:"ذكاء ينمو معك.",login:"تسجيل الدخول",register:"إنشاء حساب",email:"البريد الإلكتروني",password:"كلمة المرور",name:"الاسم",home:"الرئيسية",chat:"المحادثة",settings:"الإعدادات",logout:"تسجيل الخروج",welcome:"أهلاً",recent:"المحادثات الأخيرة",none:"لا يوجد شيء بعد.",provider:"مزوّد الذكاء الاصطناعي",notConfigured:"غير مُعدّ",configured:"مُعدّ (لم يتم فحصه مباشرة)",status:"الاستخدام",conversations:"المحادثات",messages:"الرسائل",today:"طلبات الذكاء اليوم",errors:"أخطاء اليوم",tokens:"رموز هذا الشهر (حسب المزوّد)",newChat:"محادثة جديدة",search:"بحث في السجل",type:"اكتب رسالة",send:"إرسال",copy:"نسخ",copied:"تم النسخ",del:"حذف",confirmDel:"حذف هذه المحادثة؟",retry:"إعادة محاولة الرد",edit:"تعديل وإعادة إرسال",thinking:"في انتظار المزوّد…",privacy:"رسائلك والسجل الأخير للمحادثة تُرسل إلى مزوّد الذكاء الاصطناعي المُعدّ.",language:"اللغة",theme:"المظهر",system:"النظام",light:"فاتح",dark:"داكن",changePw:"تغيير كلمة المرور",current:"كلمة المرور الحالية",newPw:"كلمة مرور جديدة (10 أحرف على الأقل)",save:"حفظ",saved:"تم الحفظ",export:"تصدير بياناتي (JSON)",later:"لم يُبنَ بعد: المعرفة، الذاكرة، البحث، النماذج، مركز المطورين.",
  bad_credentials:"البريد أو كلمة المرور غير صحيحة.",rate_limited:"محاولات كثيرة. انتظر ثم أعد المحاولة.",weak_password:"كلمة المرور بين 10 و72 حرفاً.",invalid_email:"بريد غير صالح.",invalid_name:"اسم غير صالح.",email_taken:"البريد مسجل بالفعل.",invalid_message:"الرسالة فارغة أو أطول من 8000 حرف.",no_provider:"لا يوجد مزوّد مُعدّ. اضبطه في أسرار Supabase Edge Function.",bad_csrf:"انتهت الجلسة. أعد تحميل الصفحة.",unauthenticated:"سجّل الدخول مرة أخرى.",generic:"حدث خطأ ما."}
};

Object.assign(STRINGS.en, {"newChat": "New chat", "dashboard": "Dashboard", "menu": "Menu", "today_g": "Today", "earlier": "Earlier", "rename": "Rename", "renameAsk": "New title", "regenerate": "Regenerate", "privacyTitle": "Privacy", "start": "Start chatting", "heroTitle": "Intelligence That Grows With You.", "heroSub": "Ask in Arabic or English. Your conversations are saved to your account.", "f1t": "Arabic and English", "f1": "Switch the interface and write in either language.", "f2t": "Your history", "f2": "Search, rename and delete your conversations.", "f3t": "Your data", "f3": "Export it any time, or delete your account.", "closed": "New accounts are closed right now.", "accept": "I am 18 or older and I accept the privacy notice.", "must_accept": "You need to confirm your age and accept the privacy notice.", "user_limit": "You reached today's message limit. It resets at midnight UTC.", "busy": "The AI service is busy. Try again in a moment.", "invalid_title": "Enter a title up to 200 characters.", "nothing_to_retry": "There is nothing to retry.", "publicAccess": "Public access", "allowReg": "Anyone can create an account", "userLimit": "Messages per member per day", "siteLimit": "AI requests per day for the whole site", "members": "Member accounts", "publicWarn": "Check each AI provider's terms before opening. Google's Gemini API terms require users to be 18+, restrict consumer use, and require paid service for users in the EEA, Switzerland and the UK.", "deleteAccount": "Delete account", "deleteHint": "This permanently deletes your account and conversations.", "back": "Back", "p1h": "What is stored", "pv1": "Your name, email, a hashed password, your conversations, usage records, and the IP address of security events such as sign-ins.", "p2h": "Who receives your messages", "pv2": "Each message and recent history from that conversation are sent to the AI provider the site uses, such as Google Gemini or Groq. On free plans a provider may use this content to improve its products, and people may review it. Do not send sensitive or personal information.", "p3h": "Who can see it", "pv3": "Other members cannot see your conversations. The site owner has access to the database and the hosting company stores it.", "p4h": "Your controls", "pv4": "Export or delete your conversations at any time. Members can delete their account in Settings. AI answers can be wrong; check important facts.", "yourLimit": "Your messages today", "disclaimer": "AI can make mistakes. Don't share sensitive information."});
Object.assign(STRINGS.ar, {"newChat": "محادثة جديدة", "dashboard": "لوحة المتابعة", "menu": "القائمة", "today_g": "اليوم", "earlier": "سابقاً", "rename": "إعادة تسمية", "renameAsk": "العنوان الجديد", "regenerate": "إعادة توليد", "privacyTitle": "الخصوصية", "start": "ابدأ المحادثة", "heroTitle": "ذكاء ينمو معك.", "heroSub": "اسأل بالعربية أو الإنجليزية، ومحادثاتك محفوظة في حسابك.", "f1t": "عربي وإنجليزي", "f1": "بدّل لغة الواجهة واكتب بأي من اللغتين.", "f2t": "سجلّك", "f2": "ابحث في محادثاتك وأعد تسميتها واحذفها.", "f3t": "بياناتك", "f3": "صدّرها في أي وقت أو احذف حسابك.", "closed": "التسجيل الجديد مغلق حالياً.", "accept": "عمري 18 سنة أو أكثر وأوافق على إشعار الخصوصية.", "must_accept": "يجب تأكيد العمر والموافقة على إشعار الخصوصية.", "user_limit": "وصلت إلى حد رسائل اليوم. يتجدد منتصف الليل بتوقيت UTC.", "busy": "خدمة الذكاء الاصطناعي مشغولة. حاول بعد قليل.", "invalid_title": "اكتب عنواناً لا يزيد عن 200 حرف.", "nothing_to_retry": "لا يوجد ما يمكن إعادة محاولته.", "publicAccess": "الإتاحة للناس", "allowReg": "أي شخص يمكنه إنشاء حساب", "userLimit": "رسائل كل عضو في اليوم", "siteLimit": "طلبات الذكاء للموقع كله في اليوم", "members": "حسابات الأعضاء", "publicWarn": "راجع شروط كل مزوّد قبل الفتح. شروط Gemini API تشترط أن يكون المستخدمون 18 سنة فأكثر، وتقيّد الاستخدام الاستهلاكي، وتشترط الخدمة المدفوعة لمستخدمي المنطقة الاقتصادية الأوروبية وسويسرا وبريطانيا.", "deleteAccount": "حذف الحساب", "deleteHint": "يحذف حسابك ومحادثاتك نهائياً.", "back": "رجوع", "p1h": "ما الذي يُحفظ", "pv1": "اسمك وبريدك وكلمة مرور مشفّرة ومحادثاتك وسجلات الاستخدام وعنوان IP للأحداث الأمنية مثل تسجيل الدخول.", "p2h": "من يستلم رسائلك", "pv2": "تُرسل كل رسالة مع السجل الأخير للمحادثة إلى مزوّد الذكاء الاصطناعي المستخدم في الموقع مثل Google Gemini أو Groq. في الخطط المجانية قد يستخدم المزوّد المحتوى لتحسين منتجاته وقد يراجعه أشخاص. لا ترسل معلومات حساسة أو شخصية.", "p3h": "من يمكنه رؤيتها", "pv3": "لا يرى الأعضاء الآخرون محادثاتك. مالك الموقع لديه صلاحية على قاعدة البيانات، وشركة الاستضافة تخزّنها.", "p4h": "تحكّمك", "pv4": "صدّر محادثاتك أو احذفها في أي وقت، ويمكن للأعضاء حذف حسابهم من الإعدادات. قد تخطئ الإجابات فتأكد من المعلومات المهمة.", "yourLimit": "رسائلك اليوم", "disclaimer": "قد يخطئ الذكاء الاصطناعي. لا تشارك معلومات حساسة."});

Object.assign(STRINGS.en, {showPw: "Show password", hidePw: "Hide password", capsOn: "Caps Lock is on", pwWeak: "Weak", pwOk: "Fair", pwGood: "Good", pwStrong: "Strong", reload: "Reload"});
Object.assign(STRINGS.ar, {showPw: "إظهار كلمة المرور", hidePw: "إخفاء كلمة المرور", capsOn: "زر Caps Lock مفعّل", pwWeak: "ضعيفة", pwOk: "مقبولة", pwGood: "جيدة", pwStrong: "قوية", reload: "إعادة التحميل"});
Object.assign(STRINGS.en, {profile: "Profile", tab_account: "Account", tab_appearance: "Appearance", tab_data: "Privacy & data", tab_admin: "Site admin"});
Object.assign(STRINGS.ar, {profile: "الملف الشخصي", tab_account: "الحساب", tab_appearance: "المظهر", tab_data: "الخصوصية والبيانات", tab_admin: "إدارة الموقع"});
Object.assign(STRINGS.en, {registration_closed: "New accounts are closed right now. The owner can open them in Settings > Site admin."});
Object.assign(STRINGS.ar, {registration_closed: "التسجيل الجديد مغلق حالياً. يمكن للمالك فتحه من الإعدادات ← إدارة الموقع."});
Object.assign(STRINGS.en, {confirm_email: "Check your email to confirm your account, then sign in.", email_unconfirmed: "Confirm your email first, then sign in.", network: "No connection. Check your internet and try again.", keysNote: "AI provider keys and models are stored as Supabase secrets, not in this page.", no_provider: "No AI provider is configured yet. The owner needs to add the secrets in Supabase.", deleteHint: "This permanently deletes your NEXA conversations and profile."});
Object.assign(STRINGS.en, {workspace: "Workspace"});
Object.assign(STRINGS.ar, {workspace: "مساحة العمل"});
Object.assign(STRINGS.en, {
  chatGreeting: "Welcome back, {name}",
  customInstructions: "Custom instructions",
  customInstructionsHint: "Applied to all new and existing conversations.",
  instructions: "Instructions",
  personalPreferences: "Personal preferences",
  personalPreferencesHint: "Control memory and response preferences.",
  preferredLanguage: "Preferred language",
  responseStyle: "Response style",
  enableMemory: "Enable memory",
  dailyUsage: "Daily AI usage",
  roleOwner: "Owner",
  roleMember: "Member",
  auto: "Auto",
  english: "English",
  arabic: "Arabic",
  concise: "Concise",
  balanced: "Balanced",
  detailed: "Detailed"
});
Object.assign(STRINGS.ar, {
  chatGreeting: "أهلاً بعودتك، {name}",
  customInstructions: "تعليمات مخصصة",
  customInstructionsHint: "تُطبّق على المحادثات الجديدة والحالية.",
  instructions: "التعليمات",
  personalPreferences: "التفضيلات الشخصية",
  personalPreferencesHint: "تحكّم في الذاكرة وأسلوب الرد.",
  preferredLanguage: "اللغة المفضلة",
  responseStyle: "أسلوب الرد",
  enableMemory: "تفعيل الذاكرة",
  dailyUsage: "استخدام الذكاء اليومي",
  roleOwner: "المالك",
  roleMember: "عضو",
  auto: "تلقائي",
  english: "الإنجليزية",
  arabic: "العربية",
  concise: "موجز",
  balanced: "متوازن",
  detailed: "مفصّل"
});
Object.assign(STRINGS.en, {
  agent: "Agent",
  agent_general: "General",
  agent_researcher: "Research analyst",
  agent_coder: "Coding assistant",
  agent_tutor: "Tutor",
  agent_writer: "Writing assistant",
  invalid_agent: "That agent is unavailable. Reload the page and try again.",
  session_required: "Sign in with your account to perform this action."
});
Object.assign(STRINGS.ar, {
  agent: "الوكيل",
  agent_general: "مساعد عام",
  agent_researcher: "باحث",
  agent_coder: "مساعد برمجة",
  agent_tutor: "معلّم",
  agent_writer: "مساعد كتابة",
  invalid_agent: "هذا الوكيل غير متاح. أعد تحميل الصفحة وحاول مجدداً.",
  session_required: "سجّل الدخول إلى حسابك لتنفيذ هذا الإجراء."
});
Object.assign(STRINGS.en, {
  attachFiles:"Attach files",
  dropFiles:"Drop files here to upload",
  uploading:"Uploading",
  fileReady:"Text extracted",
  fileTextUnavailable:"Uploaded; text extraction unavailable",
  analyzeFiles:"Please analyze the attached file(s).",
  waitForUploads:"Wait for the file upload to finish before sending.",
  uploadFailed:"Upload failed",
  fileTooLarge:"Each file must be 20 MB or smaller.",
  removeFile:"Remove file",
  upload_failed:"Upload failed. Check your connection and retry.",
  invalid_request:"That file is not supported or is invalid.",
  upload_not_found:"The uploaded file could not be verified. Please retry.",
  file_not_found:"One of the attached files is no longer available. Reattach it and try again.",
  file_parse_failed:"This file is malformed or could not be safely parsed.",
  invalid_upload:"The file contents do not match its declared type.",
  file_quota_exceeded:"Your file storage limit has been reached.",
  provider_interrupted:"The provider stopped after beginning its response. Retry to start a fresh answer.",
  response_truncated:"The model reached its output limit. This answer may be incomplete; send “continue” to request the rest.",
  invalid_conversation:"That conversation ID is invalid.",
  invalid_project:"That project ID is invalid.",
  project_not_found:"That project is not available to your account.",
  invalid_mode:"That chat mode is unavailable.",
  invalid_model:"That model is unavailable.",
  storage_cleanup_failed:"File cleanup failed. Please retry or contact the site owner.",
  server_error:"The server could not complete this request. Please retry."
});
Object.assign(STRINGS.ar, {
  attachFiles:"إرفاق ملفات",
  dropFiles:"أفلت الملفات هنا لرفعها",
  uploading:"جارٍ الرفع",
  fileReady:"تم استخراج النص",
  fileTextUnavailable:"تم الرفع؛ تعذّر استخراج النص",
  analyzeFiles:"يرجى تحليل الملف أو الملفات المرفقة.",
  waitForUploads:"انتظر اكتمال رفع الملف قبل الإرسال.",
  uploadFailed:"فشل الرفع",
  fileTooLarge:"يجب ألا يتجاوز حجم الملف 20 ميغابايت.",
  removeFile:"إزالة الملف",
  upload_failed:"فشل رفع الملف. تحقق من الاتصال وحاول مجدداً.",
  invalid_request:"نوع الملف غير مدعوم أو أن الملف غير صالح.",
  upload_not_found:"تعذر التحقق من الملف المرفوع. حاول مجدداً.",
  file_not_found:"أحد الملفات المرفقة لم يعد متاحاً. أعد إرفاقه وحاول مرة أخرى.",
  file_parse_failed:"الملف تالف أو تعذرت معالجته بأمان.",
  invalid_upload:"محتوى الملف لا يطابق نوعه المعلن.",
  file_quota_exceeded:"وصلت إلى حد مساحة تخزين الملفات.",
  provider_interrupted:"توقف المزوّد بعد بدء الرد. أعد المحاولة لبدء إجابة جديدة.",
  response_truncated:"وصل النموذج إلى حد الإخراج. قد تكون الإجابة غير مكتملة؛ أرسل «تابع» لطلب الباقي.",
  invalid_conversation:"معرّف المحادثة غير صالح.",
  invalid_project:"معرّف المشروع غير صالح.",
  project_not_found:"هذا المشروع غير متاح لحسابك.",
  invalid_mode:"وضع المحادثة غير متاح.",
  invalid_model:"هذا النموذج غير متاح.",
  storage_cleanup_failed:"تعذر تنظيف الملف. حاول مجدداً أو تواصل مع مالك الموقع.",
  server_error:"تعذر على الخادم إكمال الطلب. حاول مجدداً."
});
Object.assign(STRINGS.ar, {confirm_email: "تفقّد بريدك لتأكيد الحساب ثم سجّل الدخول.", email_unconfirmed: "أكّد بريدك الإلكتروني أولاً ثم سجّل الدخول.", network: "لا يوجد اتصال. تحقق من الإنترنت وحاول مجدداً.", keysNote: "مفاتيح مزوّد الذكاء والموديل محفوظة كأسرار في Supabase وليست في هذه الصفحة.", no_provider: "لم يُعدّ مزوّد الذكاء بعد. على المالك إضافة الأسرار في Supabase.", deleteHint: "يحذف محادثاتك وملفك في NEXA نهائياً."});
Object.assign(STRINGS.en, {
  deleteHint: "This permanently deletes your NEXA data and profile. Your Supabase login remains for other apps that use this account."
});
Object.assign(STRINGS.ar, {
  deleteHint: "سيحذف هذا بيانات وملف NEXA نهائياً، وسيظل تسجيل الدخول إلى Supabase متاحاً للتطبيقات الأخرى التي تستخدم الحساب نفسه."
});
Object.assign(STRINGS.en, {
  mode:"Mode",
  modeChat:"Chat",
  modeResearch:"Research",
  modeCode:"Code",
  researchEnabled:"Live web search is enabled.",
  researchDisabled:"Live web search is not configured; no search will be performed.",
  researchStatusUnknown:"Live search availability could not be checked.",
  researchSources:"Research sources",
  researchSourcesFound:"Sources returned by live search:",
  researchNoResults:"Live search returned no usable sources.",
  researchUnavailableStatus:"Live search failed; the answer below is not based on live search.",
  research_unavailable:"Live search is temporarily unavailable. Try again later.",
  imageStorageOnly:"Uploaded and stored; image contents are not analyzed.",
  fileSupportHint:"Text and office documents can be analyzed. Images are stored for preview only. Maximum 20 MB per file.",
  temporaryHelp:"Temporary chats are hidden from regular history, but are still saved to NEXA and included in data export. Reopen or delete them here; sharing is disabled.",
  startTemporaryChat:"Start temporary chat",
  openTemporaryChat:"Open",
  temporaryCannotShare:"Temporary chats cannot be shared.",
  shareHint:"Create a public link for the currently open conversation.",
  editMemory:"Edit memory",
  memorySourceUser:"Saved by you",
  invalid_project_data:"Project names must be 1–100 characters; descriptions up to 1,000 and instructions up to 4,000.",
  invalid_memory:"Memory must contain 1–4,000 characters.",
  memoryForget:"Forget",
  voiceInput:"Voice input",
  voiceStart:"Voice mode",
  voiceStop:"Stop voice",
  voiceListening:"Listening — pause briefly when you finish speaking.",
  voiceHearing:"Recognized:",
  voiceProcessing:"Sending your message…",
  voiceSpeaking:"Speaking the response…",
  voiceReadLatest:"Read latest response",
  voiceSelection:"Speech voice",
  voiceSelectionHint:"Choose a voice installed in your browser, or use automatic natural-voice selection.",
  voiceAuto:"Auto (natural voice)",
  voiceCodeOmitted:"A code block is shown on screen.",
  voicePrivacy:"Voice uses your microphone. Recognition follows the interface language. Browser speech services may process audio; NEXA stores recognized text, not raw audio.",
  p5h:"Voice and speech",
  pv5:"Voice mode listens only after you start it. Recognition follows the interface language. Browser speech-recognition services may process microphone audio under their own terms. NEXA receives and stores the recognized text as a chat message; this app does not upload or store raw microphone audio.",
  voiceInputUnsupported:"Voice input is not supported by this browser.",
  voiceOutputUnsupported:"Spoken replies are not supported by this browser.",
  voiceSpeechFailed:"Could not play the spoken response.",
  voiceNoResponse:"There is no response to read yet.",
  voicePermissionDenied:"Microphone permission was denied. Allow microphone access or type your message.",
  voiceFailed:"Voice input failed. You can type your message instead."
});
Object.assign(STRINGS.ar, {
  mode:"الوضع",
  modeChat:"محادثة",
  modeResearch:"بحث",
  modeCode:"برمجة",
  researchEnabled:"البحث المباشر على الويب مفعّل.",
  researchDisabled:"البحث المباشر غير مُعدّ؛ لن يُجرى أي بحث.",
  researchStatusUnknown:"تعذّر التحقق من توفر البحث المباشر.",
  researchSources:"مصادر البحث",
  researchSourcesFound:"المصادر التي أعادها البحث المباشر:",
  researchNoResults:"لم يُعِد البحث المباشر مصادر صالحة.",
  researchUnavailableStatus:"تعذّر البحث المباشر؛ الإجابة أدناه لا تستند إلى بحث حي.",
  research_unavailable:"البحث المباشر غير متاح مؤقتاً. حاول لاحقاً.",
  imageStorageOnly:"تم الرفع والحفظ؛ لا يجري تحليل محتوى الصور.",
  fileSupportHint:"يمكن تحليل النصوص ومستندات Office. تُحفظ الصور للمعاينة فقط. الحد الأقصى 20 ميغابايت للملف.",
  temporaryHelp:"تُخفى المحادثات المؤقتة من السجل المعتاد، لكنها تُحفظ في NEXA وتُضمّن في تصدير البيانات. يمكنك فتحها أو حذفها هنا؛ ومشاركتها معطّلة.",
  startTemporaryChat:"ابدأ محادثة مؤقتة",
  openTemporaryChat:"فتح",
  temporaryCannotShare:"لا يمكن مشاركة المحادثات المؤقتة.",
  shareHint:"أنشئ رابطاً عاماً للمحادثة المفتوحة حالياً.",
  editMemory:"تعديل الذاكرة",
  memorySourceUser:"حُفظت بواسطتك",
  invalid_project_data:"يجب أن يكون اسم المشروع من 1 إلى 100 حرف، والوصف حتى 1000 والتعليمات حتى 4000.",
  invalid_memory:"يجب أن يتراوح طول الذاكرة بين حرف واحد و4000 حرف.",
  memoryForget:"نسيان",
  voiceInput:"إدخال صوتي",
  voiceStart:"الوضع الصوتي",
  voiceStop:"إيقاف الصوت",
  voiceListening:"أستمع إليك — توقف قليلاً عند انتهاء كلامك.",
  voiceHearing:"تم التعرّف على:",
  voiceProcessing:"جارٍ إرسال رسالتك…",
  voiceSpeaking:"جارٍ نطق الإجابة…",
  voiceReadLatest:"اقرأ آخر إجابة",
  voiceSelection:"صوت الرد",
  voiceSelectionHint:"اختر صوتاً مثبتاً في المتصفح أو استخدم الاختيار التلقائي للصوت الطبيعي.",
  voiceAuto:"تلقائي (صوت طبيعي)",
  voiceCodeOmitted:"كتلة الكود معروضة على الشاشة.",
  voicePrivacy:"يستخدم الوضع الصوتي الميكروفون، ويتبع التعرّف لغة الواجهة. قد تعالج خدمات المتصفح الصوت؛ وتحفظ NEXA النص المتعرّف عليه لا التسجيل الخام.",
  p5h:"الصوت والتحدث",
  pv5:"لا يبدأ الوضع الصوتي الاستماع إلا بعد تشغيله، ويتبع التعرّف لغة الواجهة. قد تعالج خدمات التعرّف على الكلام في المتصفح صوت الميكروفون وفق شروطها. تستقبل NEXA النص المتعرّف عليه وتحفظه كرسالة محادثة؛ ولا يرفع التطبيق التسجيل الصوتي الخام أو يخزّنه.",
  voiceInputUnsupported:"الإدخال الصوتي غير مدعوم في هذا المتصفح.",
  voiceOutputUnsupported:"الردود المنطوقة غير مدعومة في هذا المتصفح.",
  voiceSpeechFailed:"تعذّر تشغيل الرد الصوتي.",
  voiceNoResponse:"لا توجد إجابة لقراءتها بعد.",
  voicePermissionDenied:"تم رفض إذن الميكروفون. اسمح باستخدامه أو اكتب رسالتك.",
  voiceFailed:"تعذّر الإدخال الصوتي. يمكنك كتابة رسالتك بدلاً منه."
});
