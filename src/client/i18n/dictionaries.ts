export type PhraseDict = Record<string, string>;

/**
 * Complete Swahili (Kiswahili) full-site dictionary + major global/regional dictionaries
 * + Core navigation, hero, auth, sidebar, footer & action translations for all 77 languages.
 */
const SW_DICTIONARY: PhraseDict = {
  // Navigation & Landing Header / Drawer
  'Solutions': 'Suluhisho',
  'Capabilities': 'Uwezo',
  'Community': 'Jamii',
  'Pricing': 'Bei',
  'Security': 'Usalama',
  'Log in': 'Ingia',
  'Get started': 'Anza sasa',
  'Open menu': 'Fungua menyu',
  'Open navigation menu': 'Fungua menyu ya urambazaji',
  'Close menu': 'Funga menyu',
  'Navigation menu': 'Menyu ya urambazaji',
  'Resources': 'Rasilimali',
  'Online Stores & M-Pesa Checkout': 'Maduka ya Mtandaoni na Malipo ya M-Pesa',
  'SaaS Dashboards & Internal Tools': 'Dashibodi za SaaS na Zana za Ndani',
  'Corporate & Agency Websites': 'Tovuti za Kampuni na Mashirika',
  'School & Clinic Portals': 'Mifumo ya Shule na Kliniki',
  'Starter Templates Gallery': 'Maktaba ya Violezo vya Kuanzia',
  'Native Hosting & Custom Domains': 'Hosting Asili na Vikoa Maalum',
  'Multi-Agent Builder Architecture': 'Muundo wa Mawakala Wengi wa AI',

  // Hero & Composer
  'Build something remarkable': 'Jenga kitu cha kipekee',
  'Bring a new product, online store, internal tool, or entire business portal to life with Selvix AI Builder.':
    'Leta bidhaa mpya, duka la mtandaoni, mfumo wa ndani, au lango zima la biashara maishani ukitumia Selvix AI Builder.',
  'Describe the website or app you want to build...':
    'Eleza tovuti au programu unayotaka kuijenga...',
  'Pick a starter prompt': 'Chagua mfano wa maelezo',
  'Try an example prompt': 'Jaribu mfano huu',
  'Build': 'Jenga',
  'Plan': 'Panga',
  'Start building with prompt': 'Anza kujenga kwa maelezo haya',
  'Explore what Selvix can build': 'Gundua kile Selvix inaweza kujenga',
  'A landing page for my logistics startup...': 'Ukurasa wa mwanzo kwa kampuni yangu ya usafirishaji...',
  'An online store with M-Pesa and USD checkout...': 'Duka la mtandaoni lenye malipo ya M-Pesa na USD...',
  'A clinic management portal with appointments...': 'Mfumo wa usimamizi wa kliniki na miadi ya wagonjwa...',
  'A fintech dashboard tracking multi-currency payouts...': 'Dashibodi ya fedha inayofuatilia malipo ya sarafu nyingi...',
  'Build an online store with product catalog, cart, and M-Pesa checkout':
    'Jenga duka la mtandaoni lenye orodha ya bidhaa, kikapu, na malipo ya M-Pesa',
  'Create a SaaS analytics dashboard with revenue charts and team roles':
    'Tengeneza dashibodi ya takwimu za SaaS yenye chati za mapato na majukumu ya timu',
  'Build a modern school portal with student fees and attendance tracking':
    'Jenga mfumo wa kisasa wa shule wenye ada za wanafunzi na mahudhurio',
  'Design an agency portfolio site with case studies and booking form':
    'Tengeneza tovuti ya shirika yenye miradi ya mfano na fomu ya miadi',

  // Solutions Showcase
  'One platform.': 'Jukwaa moja.',
  'Endless possibilities.': 'Uwezo usio na kikomo.',
  'View templates': 'Tazama violezo',
  "Show this month's M-Pesa & USD revenue.": 'Onyesha mapato ya M-Pesa na USD ya mwezi huu.',
  'Monthly Volume': 'Kiwango cha Mwezi',
  'Make a landing page for our summer launch.': 'Tengeneza ukurasa wa uzinduzi wa bidhaa zetu.',
  'Selvix Launch': 'Uzinduzi wa Selvix',
  'Launch Week': 'Wiki ya Uzinduzi',
  'Instant storefront generated in 1 prompt': 'Duka la papo hapo lililoundwa kwa maelezo 1',
  'Build similar site': 'Jenga tovuti kama hii',
  'Always include a smooth dark mode toggle.': 'Ongeza swichi laini ya hali ya giza.',
  'Theme Preview': 'Hakikisho la Mwonekano',
  'Obsidian Dark': 'Giza la Obsidian',
  'Crisp Light': 'Mwanga Safi',
  'Tap switch to preview': 'Gusa swichi kuona hakikisho',
  'Toggle demo card theme': 'Badilisha mwonekano wa kadi ya mfano',
  'Automatic WCAG contrast pairing built in.': 'Mpangilio wa rangi unaoonekana vizuri umewekwa moja kwa moja.',
  'Use template': 'Tumia kiolezo',

  // Capabilities & Metrics
  'Paid': 'Imelipwa',
  'Payments, ready locally and globally': 'Malipo tayari ndani ya nchi na kimataifa',
  'Accept M-Pesa, Mixx by Yas, Airtel Money, Stripe, and PayPal with multi-currency pricing across East Africa and global markets.':
    'Pokea M-Pesa, Mixx by Yas, Airtel Money, Stripe, na PayPal kwa sarafu nyingi Afrika Mashariki na masoko ya kimataifa.',
  'Native hosting & custom domains': 'Hosting asili na vikoa maalum',
  'Selvix handles preview deployments, domain routing, SSL checks, and full Vite + React ZIP exports. Your code always stays yours.':
    'Selvix inasimamia machapisho ya hakikisho, uelekezaji wa vikoa, uhakiki wa SSL, na upakuaji wa Vite + React ZIP. Msimbo wako unabaki kuwa wako.',
  'Safe and secure, as standard': 'Salama na yenye ulinzi wa hali ya juu',
  'Built on PostgreSQL Row-Level Security, encrypted server-side secrets, strict domain verification, and immutable audit trails.':
    'Imejengwa juu ya usalama wa PostgreSQL RLS, siri zilizosimbwa seva, uhakiki mkali wa vikoa, na kumbukumbu salama.',
  'Multi-Agent Architect, Coder & Auto-Debugger': 'Mbunifu, Mwandishi wa Msimbo na Kirekebishaji Kiotomatiki',
  'Every prompt runs through structured planning, clean TypeScript/React generation, live sandbox verification, and zero-cost error auto-fixing.':
    'Kila maelezo hupitia upangaji makini, uandishi safi wa TypeScript/React, uhakiki wa moja kwa moja, na urekebishaji hitilafu bila gharama.',
  'Try the Builder': 'Jaribu Kijenzi',
  'Solo founders, agencies, and growing companies build with Selvix AI Builder.':
    'Waanzilishi binafsi, mashirika, na kampuni zinazokua hujenga kupitia Selvix AI Builder.',
  'See customer stories': 'Soma hadithi za wateja',
  'Prompt to live app preview': 'Kutoka maelezo hadi tovuti mubashara',
  'Real React, Tailwind & TypeScript output': 'Msimbo halisi wa React, Tailwind na TypeScript',
  '3 Agents': 'Mawakala 3',
  'Architect, Coder & Auto-Fix': 'Mbunifu, Msimbo na Urekebishaji',
  'Plus free One-Click Undo on every edit': 'Pamoja na kurudisha mabadiliko kwa kubofya mara moja bure',
  '100% Own': 'Umiliki 100%',
  'Full source & ZIP exports': 'Msimbo kamili na upakuaji wa ZIP',
  'Zero lock-in with custom domain support': 'Hakuna kufungiwa, tumia kikoa chako muda wowote',

  // Customer Stories & Ecosystem
  'Proof in production': 'Uthibitisho katika matumizi halisi',
  'Real workflows shipped on Selvix': 'Mifumo halisi iliyozinduliwa kupitia Selvix',
  'Read the story': 'Soma hadithi',
  'Hide details': 'Ficha maelezo',
  'Before Selvix': 'Kabla ya Selvix',
  'Production Outcome': 'Matokeo Halisi',
  'How product teams ship client demos and payment portals 4x faster with Selvix AI Builder':
    'Jinsi timu za bidhaa zinavyozindua tovuti na mifumo ya malipo kwa kasi mara 4 zaidi na Selvix AI Builder',
  'less time from brief to demo': 'muda mfupi zaidi kutoka wazo hadi hakikisho',
  'interactive apps built per week': 'programu shirikishi zinazojengwa kila wiki',
  'average first working build': 'wastani wa toleo la kwanza linalofanya kazi',
  'Instead of wiring boilerplate layouts and payment forms from scratch before every client pitch, the team describes the workflow in Selvix AI Builder, iterates live with Click-to-Edit, and exports or publishes straight from the dashboard.':
    'Badala ya kuunda miundo ya msingi na fomu za malipo kutoka mwanzo kila mara, timu hueleza mfumo katika Selvix AI Builder, hurekebisha moja kwa moja kwa Click-to-Edit, na kuchapisha au kupakua moja kwa moja kutoka dashibodi.',
  'Replaced three disconnected SaaS subscriptions with a unified inventory and mobile money portal built in Selvix AI Builder.':
    'Walibadilisha mifumo mitatu tofauti kwa mfumo mmoja wa hesabu za bidhaa na malipo ya simu uliojengwa katika Selvix AI Builder.',
  'Manual WhatsApp orders and spreadsheet stock tracking across 4 branches.':
    'Oda za mikono kupitia WhatsApp na ufuatiliaji wa bidhaa kwenye majedwali katika matawi 4.',
  'Launched a custom React storefront + admin ledger in under 48 hours, saving $640/month.':
    'Walizindua duka la React na daftari la usimamizi chini ya saa 48, wakiokoa $640 kwa mwezi.',
  'Built internal client onboarding portals and live deployment previews for 14 regional SMEs.':
    'Walijenga mifumo ya usajili wa wateja na hakikisho mubashara kwa biashara 14 za kikanda.',
  'Waiting 3 weeks per client for custom landing pages and payment forms.':
    'Kusubiri wiki 3 kwa kila mteja kutengenezewa kurasa za mwanzo na fomu za malipo.',
  'Ships 3–4 tailored client prototypes every week with clean ZIP & custom domain handoff.':
    'Wanazindua mifano 3–4 ya wateja kila wiki pamoja na ZIP safi na vikoa maalum.',
  'Digitized patient check-in, doctor schedules, and billing summaries without hiring an external agency.':
    'Waligeuza usajili wa wagonjwa, ratiba za madaktari, na bili kuwa za kidijitali bila kuajiri wakala wa nje.',
  'Paper intake registers and delayed end-of-day reconciliation.':
    'Daftari za karatasi za wagonjwa na kuchelewa kufunga mahesabu ya siku.',
  'Cut patient check-in time by 58% across 2 outpatient clinics.':
    'Walipunguza muda wa kusajili wagonjwa kwa 58% katika kliniki 2 za wagonjwa wa nje.',
  'For building and beyond': 'Kwa kujenga na zaidi',
  'Connect databases, payment rails, AI models, and custom domains inside one cohesive workspace.':
    'Unganisha hifadhidata, mifumo ya malipo, mifano ya AI, na vikoa maalum ndani ya sehemu moja ya kazi.',
  'Your entire app stack, connected': 'Mfumo wako wote wa programu, umeunganishwa',
  'Deploy to preview routes immediately and bind your own domain whenever you launch.':
    'Chapisha kwenye hakikisho mara moja na uunganishe kikoa chako utakapokuwa tayari kuzindua.',
  'Multi-Agent': 'Mawakala Wengi',
  'Multi-Agent AI': 'AI ya Mawakala Wengi',
  'Cloud Database': 'Hifadhidata ya Wingu',
  'Frontend': 'Kiolesura cha Mbele',
  'Mobile Money': 'Malipo ya Simu',
  'Global Cards': 'Kadi za Kimataifa',
  'Version Control': 'Udhibiti wa Matoleo',
  'Email Delivery': 'Utumaji Barua pepe',
  'Native Deploy': 'Uchapishaji Asili',
  'App Deployment': 'Uchapishaji wa Programu',
  'DNS & TLS': 'DNS na TLS',
  'Ready to Use': 'Tayari Kutumika',
  'Available': 'Inapatikana',
  'Connected': 'Imeunganishwa',
  'Coming Soon': 'Inakuja Karibuni',

  // Landing Pricing Cards & Bottom CTA & Footer & Modals
  'Flexible plans from TZS 2,000 to Enterprise': 'Vifurushi nafuu kuanzia TZS 2,000 hadi Biashara Kubwa',
  'Start free or top up locally with M-Pesa, Mixx by Yas, Airtel Money, Stripe, and PayPal.':
    'Anza bure au ongeza salio kwa M-Pesa, Mixx by Yas, Airtel Money, Stripe, na PayPal.',
  'Popular': 'Maarufu',
  '/ month': '/ mwezi',
  'Free': 'Bure',
  'Pay-As-You-Go': 'Lipa Unavyotumia',
  'Pro': 'Pro',
  'Business': 'Biashara',
  'White-Label': 'White-Label',
  'Enterprise': 'Biashara Kubwa',
  'Explore AI building & preview live sites': 'Gundua ujenzi wa AI na uhakiki tovuti mubashara',
  'Editable starter templates & Monaco editor': 'Violezo vya kuanzia vinavyohaririwa na kihariri cha msimbo',
  'Full Vite + React ZIP export': 'Upakuaji kamili wa Vite + React ZIP',
  'Start fast with M-Pesa, Mixx by Yas, or Airtel Money': 'Anza haraka kupitia M-Pesa, Mixx by Yas, au Airtel Money',
  'Instant +25 AI credits from TZS 2,000': 'Salio +25 la AI papo hapo kuanzia TZS 2,000',
  'M-Pesa, Mixx by Yas, Airtel Money & HaloPesa': 'M-Pesa, Mixx by Yas, Airtel Money na HaloPesa',
  'Free Auto-Fix & One-Click Undo rollback': 'Urekebishaji bure wa hitilafu na kurudisha mabadiliko kwa kubofya 1',
  'For builders shipping production web apps': 'Kwa wajenzi wanaozindua programu halisi za wavuti',
  'Removes Selvix badge on published apps': 'Huondoa alama ya Selvix kwenye programu zilizochapishwa',
  'Unused monthly credits roll over': 'Salio la mwezi lisilotumika husogezwa mwezi ujao',
  'For teams, agencies, and custom workspaces': 'Kwa timu, mashirika, na maeneo maalum ya kazi',
  'Unlimited team seats & granular RBAC': 'Wanachama wasio na kikomo na ruhusa za majukumu',
  'Shared brand templates & audit logs': 'Violezo vya pamoja vya chapa na kumbukumbu za ukaguzi',
  'Enterprise SSO & custom domains ready': 'Enterprise SSO na vikoa maalum viko tayari',
  'Ready to bring your idea to life?': 'Uko tayari kuleta wazo lako maishani?',
  'Describe the website or app you want to launch...': 'Eleza tovuti au programu unayotaka kuzindua...',
  'Free starter credits included on signup': 'Salio la bure la kuanzia linatolewa unapojisajili',
  'Build now': 'Jenga sasa',
  'Product': 'Bidhaa',
  'AI App Builder': 'Kijenzi cha Programu cha AI',
  'Starter Templates': 'Violezo vya Kuanzia',
  'Plans & Pricing': 'Vifurushi na Bei',
  'Native Hosting': 'Hosting Asili',
  'Online Stores': 'Maduka ya Mtandaoni',
  'Fintech Portals': 'Mifumo ya Fedha',
  'Agencies & Teams': 'Mashirika na Timu',
  'Internal Tools': 'Zana za Ndani',
  'Customer Stories': 'Hadithi za Wateja',
  'Security & RLS': 'Usalama na RLS',
  'Sign In': 'Ingia',
  'Legal & Support': 'Sheria na Msaada',
  'Privacy Policy': 'Sera ya Faragha',
  'Terms of Service': 'Masharti ya Huduma',
  'All rights reserved.': 'Haki zote zimehifadhiwa.',
  'Close': 'Funga',
  'Close templates gallery': 'Funga maktaba ya violezo',
  'Close legal dialog': 'Funga dirisha la sheria',
  'Selvix AI Builder Starter Templates': 'Violezo vya Kuanzia vya Selvix AI Builder',
  'Pick any starter template to sign up and customize immediately.':
    'Chagua kiolezo chochote ili kujisajili na kukibadilisha mara moja.',
  'Selvix AI Builder — Terms of Service': 'Selvix AI Builder — Masharti ya Huduma',
  'Selvix AI Builder — Privacy Policy': 'Selvix AI Builder — Sera ya Faragha',
  'Selvix AI Builder empowers you to build, edit, preview, export, and publish web applications. You retain ownership of all source code generated in your workspace.':
    'Selvix AI Builder inakuwezesha kujenga, kuhariri, kuhakiki, kupakua, na kuchapisha programu za wavuti. Unabaki na umiliki wa msimbo wote unaotengenezwa kwenye eneo lako la kazi.',
  'Free accounts include starter credits and display the Selvix watermark badge on published previews. Paid plans unlock higher monthly credits and white-label deployments.':
    'Akaunti za bure zinajumuisha salio la kuanzia na huonyesha alama ya Selvix kwenye hakikisho. Vifurushi vya kulipia hufungua salio kubwa na machapisho bila alama.',
  'User authentication tokens, project configurations, and secrets are protected using PostgreSQL Row-Level Security and encrypted credential storage.':
    'Tokeni za kuingia, mipangilio ya miradi, na siri zinalindwa kwa usalama wa PostgreSQL RLS na hifadhi iliyosimbwa.',
  'For privacy inquiries, contact': 'Kwa maswali ya faragha, wasiliana kupitia',

  // Orbital Ecosystem & Auto-Swiping Trusted Stack Showcase
  'Trusted across leading stacks & payment networks worldwide':
    'Inaaminika katika mifumo ya kisasa na mitandao ya malipo duniani kote',
  '4.9 Developer Experience': '4.9 Uzoefu wa Wasanidi',
  'Instant Multi-Agent Builder': 'Kijenzi cha Mawakala Wengi wa Papo Hapo',
  'AI-powered tools to ship remarkably fast': 'Zana za AI zilizoundwa kuzindua miradi kwa kasi kubwa',
  'From simple storefronts to complex SaaS portals, plan, build, and deploy everything inside one cohesive Selvix workspace.':
    'Kuanzia maduka rahisi hadi mifumo mikubwa ya SaaS, panga, jenga, na uchapishe kila kitu ndani ya sehemu moja ya Selvix.',
  'Get started free': 'Anza bure sasa',
  'Explore capabilities': 'Gundua uwezo',
  'launched': 'alizindua',
  'connected': 'aliunganisha',
  'deployed': 'alichapisha',
  'verified': 'alihakiki',
  'M-Pesa & Stripe Storefront': 'Duka la M-Pesa na Stripe',
  'PostgreSQL RLS & API Routes': 'PostgreSQL RLS na Njia za API',
  'Live Preview on Custom Domain': 'Hakikisho Mubashara kwenye Kikoa Maalum',
  'Universal Web ZIP Export': 'Upakuaji wa Universal Web ZIP',
  '2 min ago · Dar es Salaam': 'Dakika 2 zilizopita · Dar es Salaam',
  '5 min ago · Nairobi': 'Dakika 5 zilizopita · Nairobi',
  '8 min ago · Auto-Debugger': 'Dakika 8 zilizopita · Kirekebishaji Kiotomatiki',
  '12 min ago · Production Ready': 'Dakika 12 zilizopita · Tayari kwa Matumizi',

  // Language Selector UI
  'Language': 'Lugha',
  'Select language': 'Chagua lugha',
  'Search 77 languages...': 'Tafuta kati ya lugha 77...',
  'Popular languages': 'Lugha maarufu',
  'All languages': 'Lugha zote',

  // Auth Page
  'Back to Selvix AI Builder': 'Rudi Selvix AI Builder',
  'Create your account': 'Fungua akaunti yako',
  'Welcome back': 'Karibu tena',
  'Start building full-stack apps and websites with Selvix AI Builder.':
    'Anza kujenga programu na tovuti kamili ukitumia Selvix AI Builder.',
  'Sign in to continue to your Selvix AI Builder projects.':
    'Ingia ili kuendelea na miradi yako ya Selvix AI Builder.',
  'Continue with Google': 'Endelea na Google',
  'Continue with GitHub': 'Endelea na GitHub',
  'Continue with Apple': 'Endelea na Apple',
  'Last used': 'Iliyotumika mwisho',
  'Email': 'Barua pepe',
  'Email address': 'Anwani ya barua pepe',
  'Email Address': 'Anwani ya Barua Pepe',
  'Full name': 'Jina kamili',
  'Full Name': 'Jina Kamili',
  'e.g. Asha Mwangi': 'mf. Asha Mwangi',
  'Password': 'Nenosiri',
  'Create password (min 6 chars)': 'Tengeneza nenosiri (angalau herufi 6)',
  'Enter your password': 'Weka nenosiri lako',
  'Hide password': 'Ficha nenosiri',
  'Show password': 'Onyesha nenosiri',
  'Continue': 'Endelea',
  'Change': 'Badilisha',
  'OR': 'AU',
  'Already have an account?': 'Tayari una akaunti?',
  "Don't have an account?": 'Huna akaunti bado?',
  'New to Selvix AI Builder?': 'Mgeni katika Selvix AI Builder?',
  'Create account': 'Fungua akaunti',
  'Create Account': 'Fungua Akaunti',
  'Sign up': 'Jisajili',
  'Forgot password?': 'Umesahau nenosiri?',
  'Use another email': 'Tumia barua pepe nyingine',
  'Ready to build after sign-in': 'Tayari kujenga baada ya kuingia',
  'By signing up you agree to our': 'Kwa kujisajili unakubaliana na',
  'and': 'na',
  'SSO & RBAC are available on Business and Enterprise plans':
    'SSO na RBAC zinapatikana kwenye vifurushi vya Biashara na Enterprise.',
  'SSO & RBAC are available on': 'SSO na RBAC zinapatikana kwenye vifurushi vya',
  'Business and Enterprise': 'Biashara na Enterprise',
  'plans': 'vifurushi',
  'Selvix AI Builder lets you generate, edit, preview, export, and publish web applications. You retain ownership of the source code you generate and export from your workspace.':
    'Selvix AI Builder inakuwezesha kuunda, kuhariri, kuhakiki, kupakua, na kuchapisha programu za wavuti. Unabaki na umiliki wa msimbo unaozalisha na kupakua.',
  'Free accounts include starter credits and carry the Selvix badge on published previews. Upgrading to a paid tier removes the badge where configured.':
    'Akaunti za bure zinajumuisha salio la kuanzia na zina alama ya Selvix kwenye hakikisho. Kupanda kwenda kifurushi cha kulipia huondoa alama hiyo.',
  'Your authentication tokens, project configurations, and secrets are protected on the server with PostgreSQL Row-Level Security and encrypted credential storage.':
    'Tokeni zako za kuingia, mipangilio ya miradi, na siri zinalindwa kwenye seva kwa usalama wa PostgreSQL RLS na hifadhi iliyosimbwa.',
  'We only store the profile, project metadata, and usage data needed to operate your workspace. Questions? Contact':
    'Tunahifadhi tu wasifu, taarifa za miradi, na matumizi yanayohitajika kuendesha eneo lako la kazi. Una swali? Wasiliana kupitia',
  'Sign-in window was closed before completing.': 'Dirisha la kuingia lilifungwa kabla ya kukamilika.',
  'Pop-up was blocked by your browser. Please allow pop-ups and try again.':
    'Dirisha ibukizi lilizuiwa na kivinjari chako. Tafadhali ruhusu madirisha ibukizi kisha jaribu tena.',
  'An account with this email already exists. Switch to Log in below.':
    'Akaunti yenye barua pepe hii tayari ipo. Badili kwenda Ingia hapo chini.',
  'Invalid email or password. Please check your credentials and try again.':
    'Barua pepe au nenosiri si sahihi. Tafadhali hakikisha taarifa zako na ujaribu tena.',
  'Password should be at least 6 characters long.': 'Nenosiri linapaswa kuwa angalau herufi 6.',
  'Please enter a valid email address.': 'Tafadhali weka anwani sahihi ya barua pepe.',
  'Please enter a valid email address to continue.': 'Tafadhali weka anwani sahihi ya barua pepe ili kuendelea.',
  'Password must be at least 6 characters.': 'Nenosiri lazima liwe na angalau herufi 6.',
  'Please enter your full name.': 'Tafadhali weka jina lako kamili.',
  'Too many attempts. Please wait a moment before trying again.':
    'Majaribio mengi mno. Tafadhali subiri kidogo kabla ya kujaribu tena.',
  'Enter your email address first to receive a password reset link.':
    'Weka anwani yako ya barua pepe kwanza ili kupokea kiungo cha kuweka nenosiri jipya.',
  'Authentication failed. Please try again.': 'Uthibitishaji umeshindwa. Tafadhali jaribu tena.',

  // Logged-in Sidebar & Navigation
  'Home': 'Nyumbani',
  'Analytics': 'Takwimu',
  'Search': 'Tafuta',
  'Projects': 'Miradi',
  'Recent': 'Za hivi karibuni',
  'All projects': 'Miradi yote',
  'All Projects': 'Miradi Yote',
  'Recent Projects': 'Miradi ya Hivi Karibuni',
  'Starred Projects': 'Miradi Yenye Nyota',
  'Starred': 'Zenye nyota',
  'AI Builder': 'Kijenzi cha AI',
  'Deployments': 'Machapisho',
  'Templates': 'Violezo',
  'Usage & Credits': 'Matumizi na Salio',
  'Settings': 'Mipangilio',
  'Appearance': 'Mwonekano',
  'Help & Support': 'Msaada na Usaidizi',
  'Admin Panel': 'Jopo la Msimamizi',
  'Share Invite': 'Alika Marafiki',
  'Invite friends to Selvix': 'Alika marafiki kujiunga na Selvix',
  'Upgrade to Pro': 'Panda kwenda Pro',
  'Log out': 'Ondoka',
  'Expand sidebar': 'Panua menyu',
  'Collapse sidebar': 'Kunja menyu',
  'Switch to light mode': 'Badili kwenda mwanga',
  'Switch to dark mode': 'Badili kwenda giza',
  'Toggle theme': 'Badili mwonekano',
  'Open Appearance settings': 'Fungua mipangilio ya mwonekano',
  'Appearance & theme': 'Mwonekano na mandhari',

  // Dashboard / Home
  'Describe It. Build It. Launch It.': 'Eleza. Jenga. Zindua.',
  'New': 'Mpya',
  'Introducing Selvix AI Builder': 'Tunakuletea Selvix AI Builder',
  'What should we build,': 'Tujenge nini,',
  'My projects': 'Miradi yangu',
  'Browse all': 'Tazama yote',
  'Continue →': 'Endelea →',
  'No projects created yet. Describe your app idea above and Selvix AI will build it into your project history.':
    'Bado hujaanza mradi wowote. Eleza wazo lako hapo juu na Selvix AI italijenga kwenye historia yako.',
  'No templates published right now. Ask Selvix AI above to build any custom app from scratch.':
    'Hakuna violezo vilivyochapishwa kwa sasa. Muombe Selvix AI hapo juu akujengee programu yoyote kutoka mwanzo.',
  'Describe your app or write instructions for your attached designs & files...':
    'Eleza programu yako au andika maelekezo kwa picha na faili ulizoambatanisha...',
  'Drop images, screenshots, PDF/DOCX/TXT, or code files here...':
    'Dondosha picha, picha za skrini, faili za PDF/DOCX/TXT au msimbo hapa...',
  'Customize theme & dashboard background': 'Badilisha mandhari na usuli wa dashibodi',
  'Toggle architecture planning mode': 'Washa/zima hali ya upangaji wa muundo',
  'Build mode active': 'Hali ya ujenzi imewashwa',
  'Build mode': 'Hali ya ujenzi',
  'Build with Selvix AI': 'Jenga kwa Selvix AI',
  'Ask Selvix to create a fintech dashboard with NGN & USD...':
    'Muombe Selvix atengeneze dashibodi ya fedha yenye NGN na USD...',
  'Ask Selvix to build an e-commerce store with live cart...':
    'Muombe Selvix ajenge duka la mtandaoni lenye kikapu mubashara...',
  'Ask Selvix to create a school management portal...':
    'Muombe Selvix atengeneze mfumo wa usimamizi wa shule...',
  'Ask Selvix to build a modern corporate website...':
    'Muombe Selvix ajenge tovuti ya kisasa ya kampuni...',
  'Create a fintech SaaS landing page for Africa':
    'Tengeneza ukurasa wa mwanzo wa SaaS ya fedha kwa Afrika',
  'Build an e-commerce storefront with cart and checkout':
    'Jenga duka la mtandaoni lenye kikapu na malipo',
  'Create a school portal with student attendance & fees':
    'Tengeneza mfumo wa shule wenye mahudhurio na ada za wanafunzi',
  'chats': 'mazungumzo',
  'files': 'faili',

  // Settings Page
  'Workspace Settings': 'Mipangilio ya Eneo la Kazi',
  'Back to Dashboard': 'Rudi Dashibodi',
  'Display Language': 'Lugha ya Tovuti',
  'Choose the language used across Selvix AI Builder menus, buttons, and pages.':
    'Chagua lugha inayotumika kwenye menyu, vitufe, na kurasa zote za Selvix AI Builder.',
  'Interface & Editor Preferences': 'Mapendeleo ya Kiolesura na Kihariri',
  'Auto-refresh Sandboxed Preview': 'Onyesha upya hakikisho kiotomatiki',
  'Automatically re-bundle when files are saved or updated by AI.':
    'Kusanya upya msimbo kiotomatiki faili zinapohifadhiwa au kusasishwa na AI.',
  'Monaco Editor Font Size': 'Ukubwa wa Herufi za Msimbo',
  'Adjust code legibility in the workspace editor.': 'Rekebisha ukubwa wa herufi za msimbo kwenye kihariri.',
  'Enabled': 'Imewashwa',
  'Manual Only': 'Kwa Mkono Tu',
  'Data Persistence (MVP Architecture)': 'Uhifadhi wa Data (Muundo wa MVP)',
  'Reset Local Workspace Data': 'Futa Data ya Eneo la Kazi',
  'Reset Local Workspace': 'Weka Upya Eneo la Kazi',
  'Reset Workspace': 'Weka Upya',

  // Plans & Checkout Page
  'Plans & Smart Billing': 'Vifurushi na Malipo Mahiri',
  'Flexible AI Builder Plans for Local & Global Teams':
    'Vifurushi Rahisi vya Kijenzi cha AI kwa Timu za Ndani na Kimataifa',
  'Monthly': 'Kila Mwezi',
  'Annual -20%': 'Kila Mwaka -20%',
  'Most Popular': 'Maarufu Zaidi',
  'Flexible Top-Up': 'Ongeza Salio Kwa Uhuru',
  'Current Plan': 'Kifurushi cha Sasa',
  'Select Free': 'Chagua Bure',
  'Your Country': 'Nchi Yako',
  'Payment Method': 'Njia ya Malipo',
  'Card Payment': 'Malipo kwa Kadi',
  'Card / Online Payment': 'Malipo kwa Kadi / Mtandaoni',
  'WhatsApp Order': 'Agiza kwa WhatsApp',
  'Manual merchant verification': 'Uhakiki wa muuzaji kwa mkono',
  'Mobile Money Network': 'Mtandao wa Pesa kwa Simu',
  'Payment Provider': 'Mtoa Huduma ya Malipo',
  'Mobile Money Phone Number': 'Namba ya Simu ya Malipo',
  'Select Configured Card Gateway': 'Chagua Mfumo wa Malipo wa Kadi',
  'Back to Plans': 'Rudi kwenye Vifurushi',
  'Order via WhatsApp': 'Agiza kupitia WhatsApp',
  'Continue via WhatsApp': 'Endelea kupitia WhatsApp',
  'Open Secure Payment Checkout': 'Fungua Ukurasa Salama wa Malipo',
  'Payment Verified & Activated': 'Malipo Yamethibitishwa na Kuanzishwa',
  'Payment Pending Confirmation': 'Malipo Yanasubiri Uthibitisho',
  'Free Bug Auto-Fix': 'Urekebishaji Hitilafu Bure',
  'Error repairs cost 0 credits — only new builds consume credits.':
    'Kurekebisha hitilafu ni bure (salio 0) — ujenzi mpya pekee hutumia salio.',
  'Team Roles & Permissions': 'Majukumu na Ruhusa za Timu',
  'Assign Owner, Admin, Can Edit, or Can View access on every project.':
    'Weka ruhusa za Mmiliki, Msimamizi, Hariri, au Tazama kwa kila mradi.',
  'Country-Aware Checkout': 'Malipo Kulingana na Nchi',
  'Buy Extra AI Credit Top-Ups': 'Nunua Salio la Ziada la AI',
  'Monthly Credit Volume': 'Kiwango cha Salio la Mwezi',
  'Team Credit Pool': 'Salio la Pamoja la Timu',
  'Switch to Free': 'Hamia Kifurushi cha Bure',

  // Projects, Deployments, Usage, Analytics, Templates, Help, Profile
  'New Project': 'Mradi Mpya',
  'Create Project': 'Anza Mradi',
  'Search projects...': 'Tafuta miradi...',
  'No matching projects found': 'Hakuna miradi inayolingana iliyopatikana',
  'Create a new project or adjust your search filter.': 'Anza mradi mpya au badilisha utafutaji wako.',
  'Continue Chat': 'Endelea Kuzungumza',
  'Rename': 'Badilisha Jina',
  'Export ZIP': 'Pakua ZIP',
  'Delete Project': 'Futa Mradi',
  'Deploy Website': 'Chapisha Tovuti',
  'Deploy Preview': 'Chapisha Hakikisho',
  'Redeploy': 'Chapisha Tena',
  'Deploying...': 'Inachapisha...',
  'Selvix Deployments': 'Machapisho ya Selvix',
  'Open Code': 'Fungua Msimbo',
  'Preview Mode': 'Hali ya Hakikisho',
  'Preview Ready': 'Hakikisho Tayari',
  'Preview Deployment Mode': 'Hali ya Uchapishaji wa Hakikisho',
  'Overview': 'Muhtasari',
  'Build Logs': 'Kumbukumbu za Ujenzi',
  'Build Config & Sandbox': 'Mipangilio ya Ujenzi',
  'Domains & Settings': 'Vikoa na Mipangilio',
  'Deployment Status': 'Hali ya Uchapishaji',
  'Detected Framework': 'Mfumo Uliotambuliwa',
  'Latest Bundle': 'Kifurushi cha Mwisho',
  'Hosting Mode': 'Hali ya Hosting',
  'Open Preview': 'Fungua Hakikisho',
  'Custom Domain': 'Kikoa Maalum',
  'Configure': 'Sanidi',
  'Copy Logs': 'Nakili Kumbukumbu',
  'Rollback': 'Rejesha Toleo',
  'Save Build Config': 'Hifadhi Mipangilio',
  'Save Domain Settings': 'Hifadhi Mipangilio ya Kikoa',
  'Delete Deployment': 'Futa Chapisho',
  'Usage & AI Credits': 'Matumizi na Salio la AI',
  'Plans & Buy Credits': 'Vifurushi na Nunua Salio',
  'AI Requests Logged': 'Maombi ya AI Yaliyorekodiwa',
  'Total Tokens Consumed': 'Jumla ya Tokeni Zilizotumika',
  'Credits Remaining': 'Salio Lililobaki',
  'Server AI Engine': 'Injini ya AI ya Seva',
  'Configured': 'Imesanidiwa',
  'Not Configured': 'Haijasanidiwa',
  'Checking...': 'Inakagua...',
  'Generation Ledger': 'Daftari la Ujenzi wa AI',
  'No AI generations recorded yet': 'Bado hakuna ujenzi wa AI uliorekodiwa',
  'Submit a prompt from the Dashboard or AI Builder workspace to track token usage here.':
    'Tuma maelezo kutoka Nyumbani au Kijenzi cha AI ili kufuatilia matumizi ya tokeni hapa.',
  'Timestamp': 'Muda',
  'Project': 'Mradi',
  'Mode': 'Hali',
  'Model': 'Muundo',
  'Status': 'Hali',
  'Tokens': 'Tokeni',
  'Credits': 'Salio',
  'Success': 'Imefanikiwa',
  'Failed': 'Imeshindikana',
  'All Workspace Traffic': 'Matembezi Yote ya Eneo la Kazi',
  'Last 7 Days': 'Siku 7 Zilizopita',
  'Last 30 Days': 'Siku 30 Zilizopita',
  'Last 90 Days': 'Siku 90 Zilizopita',
  'Custom Range': 'Muda Maalum',
  "Here's how your platform is performing today.":
    'Hivi ndivyo mfumo na miradi yako inavyofanya kazi leo.',
  'Total Visits': 'Jumla ya Matembezi',
  'Unique Visitors': 'Wageni Wapya',
  'Page Views': 'Mitazamo ya Kurasa',
  'Avg. Duration': 'Muda wa Wastani',
  'Bounce Rate': 'Kiwango cha Kuondoka',
  'Traffic Overview': 'Mwenendo wa Matembezi',
  'Traffic Sources': 'Vyanzo vya Trafiki',
  'Top Pages': 'Kurasa Bora',
  'Devices': 'Vifaa',
  'Countries': 'Nchi',
  'Live Visitors': 'Wageni Waliopo Sasa',
  'Online Now': 'Mtandaoni Sasa',
  'Editable React + TypeScript scaffolds': 'Violezo vya React + TypeScript vinavyohaririwa',
  'Use Template': 'Tumia Kiolezo',
  'Help & Support — Selvix Technology': 'Msaada na Usaidizi — Selvix Technology',
  'How can we help you build faster?': 'Tunawezaje kukusaidia kujenga kwa haraka zaidi?',
  'Builder Profile': 'Wasifu wa Mjenzi',
  'Workspace Name': 'Jina la Eneo la Kazi',
  'Primary Market / Region': 'Soko Kuu / Eneo',
  'Role': 'Jukumu',
  'Save Profile': 'Hifadhi Wasifu',
  'Profile updated': 'Wasifu umesasishwa',
  'Delete': 'Futa',
  'Save': 'Hifadhi',
  'Cancel': 'Ghairi',
  'Profile': 'Wasifu',

  // Integrations Workspace & Connectors
  'Integrations': 'Viunganishi',
  'INTEGRATIONS': 'VIUNGANISHI',
  'One-click Google Workspace OAuth & encrypted API keys':
    'Unganisha Google Workspace kwa kubofya mara moja na funguo za API zilizosimbwa',
  'Add custom': 'Ongeza maalum',
  'Refresh integrations': 'Onyesha upya viunganishi',
  'All integrations': 'Viunganishi vyote',
  'Google Workspace': 'Google Workspace',
  'Developer': 'Wasanidi',
  'Payments': 'Malipo',
  'Marketing': 'Masoko',
  'Microsoft': 'Microsoft',
  'Custom': 'Maalum',
  '· Auto OAuth': '· OAuth Kiotomatiki',
  'Connecting...': 'Inaunganisha...',
  'Connect': 'Unganisha',
  'Manage': 'Simamia',
  'Open': 'Fungua',
  'Disconnect': 'Tenganisha',
  'Featured Workflow Connector': 'Kiunganishi Maalum Kilichopendekezwa',
  'Say welcome to every sign-up': 'Karibisha kila mtumiaji mpya moja kwa moja',
  'Automatic Google OAuth + API Keys': 'Google OAuth Kiotomatiki + Funguo za API',
  'Open Gmail': 'Fungua Gmail',
  'Sign in with Google for Gmail': 'Ingia na Google kwa Gmail',
  'Recommended': 'Inapendekezwa',
  'Based on your active apps and workspace workflows':
    'Kulingana na programu zako na mtiririko wa kazi',
  'Custom Connectors': 'Viunganishi Maalum',
  'No matching integrations found': 'Hakuna viunganishi vinavyolingana vilivyopatikana',
  'Try a different filter or add your own custom API / webhook integration.':
    'Jaribu kichujio kingine au ongeza API au webhook yako maalum.',
  'Currently Connected': 'Imeunganishwa kwa Sasa',
  'Account Label (optional)': 'Jina la Akaunti (si lazima)',
  'AES-256 encrypted server-side': 'Imesimbwa kwa usalama wa AES-256 kwenye seva',
  'Save & Connect': 'Hifadhi na Unganisha',
  'Saving...': 'Inahifadhi...',
  'Add Custom Integration': 'Ongeza Kiunganishi Maalum',
  'Connect any external REST API, webhook, or payment provider':
    'Unganisha REST API yoyote ya nje, webhook, au mfumo wa malipo',
  'Connector Name': 'Jina la Kiunganishi',
  'Category': 'Kundi',
  'API / Webhook Endpoint URL': 'Anwani ya API / Webhook (URL)',
  'API Key / Secret Token (optional)': 'Ufunguo wa API / Tokeni ya Siri (si lazima)',
  'Logo URL or Upload': 'Kiungo cha Nembo au Pakia',
  'Upload': 'Pakia',
  'Description': 'Maelezo',
  'Add Integration': 'Ongeza Kiunganishi',
  'Adding...': 'Inaongeza...',
  'Sign in with Google': 'Ingia na Google',
  'Authorizing Google...': 'Inathibitisha Google...',
  'Recent Inbox Threads': 'Barua pepe za Hivi Karibuni',
  'Refresh': 'Onyesha upya',
  'No recent emails loaded.': 'Hakuna barua pepe za hivi karibuni zilizopakiwa.',
  'Send Email via Gmail': 'Tuma Barua pepe kupitia Gmail',
  'Subject': 'Kichwa cha Habari',
  'Review & Send': 'Kagua na Tuma',
  'Recent Drive Files': 'Faili za Hivi Karibuni za Drive',
  'Load Sheet': 'Pakia Jedwali',
  'Upcoming Events': 'Matukio Yajayo',
  'No upcoming events scheduled.': 'Hakuna matukio yajayo yaliyopangwa.',
  'Confirm Sending Email via Gmail': 'Thibitisha Kutuma Barua pepe kupitia Gmail',
  'Confirm & Send': 'Thibitisha na Tuma',
  'Sending...': 'Inatuma...',
  'Send welcome emails when someone signs up, connect Gmail, Stripe, AzamPay...':
    'Tuma barua pepe za kukaribisha, unganisha Gmail, Stripe, AzamPay...',

  // Proof in Production Stories Updates
  'Unified multi-branch inventory & mobile money storefront':
    'Mfumo mmoja wa hesabu ya matawi mengi na duka la malipo ya simu',
  'Client onboarding portals & live regional SME previews':
    'Mifumo ya usajili wa wateja na hakikisho mubashara kwa biashara ndogo',
  'Digital clinic intake, scheduling & billing workspace':
    'Usajili wa wagonjwa wa kidijitali, ratiba na malipo ya kliniki',
  'Launches branded, mobile-ready client prototypes and billing portals in under 6 minutes with universal ZIP and domain export.':
    'Huzindua mifano ya tovuti za wateja na mifumo ya bili chini ya dakika 6 pamoja na upakuaji wa ZIP na kikoa.',
  'SaaS spend saved': 'Gharama za SaaS zilizookolewa',
  'brief to live launch': 'kutoka wazo hadi uzinduzi',
  'onboarded portals': 'mifumo iliyounganishwa',
  'faster client delivery': 'kasi zaidi ya uwasilishaji',
  'faster patient check-in': 'kasi zaidi ya usajili wa wagonjwa',
  'clinics live in week 1': 'kliniki zilizoanza wiki ya 1',

  // Email/Password Registration & 6-Digit OTP Reset
  'Reset password with OTP': 'Weka upya nenosiri kwa OTP',
  'Enter the 6-digit numeric OTP sent to your email and set a new password.':
    'Weka namba ya OTP ya tarakimu 6 iliyotumwa kwenye barua pepe yako kisha weka nenosiri jipya.',
  '6-Digit Email OTP': 'OTP ya Tarakimu 6 (Barua pepe)',
  'New Password': 'Nenosiri Jipya',
  'Resend OTP': 'Tuma tena OTP',
  'Verify OTP & Reset Password': 'Thibitisha OTP & Weka Nenosiri',
  'Back to Sign In': 'Rudi Kwenye Kuingia',
  'Verify project collaborator access to open the shared workspace in your account.':
    'Thibitisha ruhusa ya ushirikiano wa mradi ili kufungua mradi huu ndani ya akaunti yako.',
};

const FR_DICTIONARY: PhraseDict = {
  'Solutions': 'Solutions',
  'Capabilities': 'Capacités',
  'Community': 'Communauté',
  'Pricing': 'Tarifs',
  'Security': 'Sécurité',
  'Log in': 'Se connecter',
  'Get started': 'Commencer',
  'Resources': 'Ressources',
  'Build something remarkable': 'Créez quelque chose de remarquable',
  'Bring a new product, online store, internal tool, or entire business portal to life with Selvix AI Builder.':
    'Donnez vie à un nouveau produit, une boutique en ligne, un outil interne ou un portail complet avec Selvix AI Builder.',
  'Describe the website or app you want to build...': 'Décrivez le site ou l’application à créer...',
  'Build': 'Créer',
  'Plan': 'Planifier',
  'Explore what Selvix can build': 'Découvrir ce que Selvix peut créer',
  'One platform.': 'Une plateforme.',
  'Endless possibilities.': 'Possibilités infinies.',
  'View templates': 'Voir les modèles',
  'Payments, ready locally and globally': 'Paiements prêts localement et à l’international',
  'Native hosting & custom domains': 'Hébergement natif et domaines personnalisés',
  'Safe and secure, as standard': 'Sûr et sécurisé par défaut',
  'Try the Builder': 'Essayer l’éditeur',
  'See customer stories': 'Voir les témoignages',
  'Proof in production': 'Preuves en production',
  'Read the story': 'Lire l’histoire',
  'Hide details': 'Masquer les détails',
  'Ready to bring your idea to life?': 'Prêt à donner vie à votre idée ?',
  'Build now': 'Créer maintenant',
  'Privacy Policy': 'Politique de confidentialité',
  'Terms of Service': 'Conditions d’utilisation',
  'All rights reserved.': 'Tous droits réservés.',
  'Create your account': 'Créer votre compte',
  'Welcome back': 'Bon retour',
  'Continue with Google': 'Continuer avec Google',
  'Continue with GitHub': 'Continuer avec GitHub',
  'Continue with Apple': 'Continuer avec Apple',
  'Continue': 'Continuer',
  'Already have an account?': 'Vous avez déjà un compte ?',
  'New to Selvix AI Builder?': 'Nouveau sur Selvix AI Builder ?',
  'Create account': 'Créer un compte',
  'Create Account': 'Créer un compte',
  'Back to Selvix AI Builder': 'Retour à Selvix AI Builder',
  'Home': 'Accueil',
  'Analytics': 'Analytique',
  'Search': 'Rechercher',
  'Projects': 'Projets',
  'Recent': 'Récents',
  'All projects': 'Tous les projets',
  'Starred': 'Favoris',
  'AI Builder': 'Éditeur IA',
  'Deployments': 'Déploiements',
  'Templates': 'Modèles',
  'Usage & Credits': 'Utilisation et crédits',
  'Plans & Pricing': 'Plans et tarifs',
  'Settings': 'Paramètres',
  'Appearance': 'Apparence',
  'Help & Support': 'Aide et support',
  'Admin Panel': 'Panneau Admin',
  'Share Invite': 'Inviter',
  'Upgrade to Pro': 'Passer à Pro',
  'Log out': 'Déconnexion',
  'Language': 'Langue',
  'Display Language': 'Langue d’affichage',
  'Select language': 'Choisir la langue',
  'Search 77 languages...': 'Rechercher parmi 77 langues...',
  'Close': 'Fermer',
  'Save': 'Enregistrer',
  'Cancel': 'Annuler',
  'Delete': 'Supprimer',
  'My projects': 'Mes projets',
  'Browse all': 'Tout parcourir',
};

const AR_DICTIONARY: PhraseDict = {
  'Solutions': 'الحلول',
  'Capabilities': 'القدرات',
  'Community': 'المجتمع',
  'Pricing': 'الأسعار',
  'Security': 'الأمان',
  'Log in': 'تسجيل الدخول',
  'Get started': 'ابدأ الآن',
  'Resources': 'الموارد',
  'Build something remarkable': 'ابنِ شيئًا استثنائيًا',
  'Bring a new product, online store, internal tool, or entire business portal to life with Selvix AI Builder.':
    'أطلق منتجًا جديدًا أو متجرًا إلكترونيًا أو أداة داخلية أو بوابة أعمال متكاملة مع Selvix AI Builder.',
  'Describe the website or app you want to build...': 'صف الموقع أو التطبيق الذي تريد بناءه...',
  'Build': 'بناء',
  'Plan': 'تخطيط',
  'Explore what Selvix can build': 'استكشف ما يمكن لـ Selvix بناؤه',
  'One platform.': 'منصة واحدة.',
  'Endless possibilities.': 'إمكانيات لا محدودة.',
  'View templates': 'عرض القوالب',
  'Payments, ready locally and globally': 'مدفوعات جاهزة محليًا وعالميًا',
  'Native hosting & custom domains': 'استضافة أصلية ونطاقات مخصصة',
  'Safe and secure, as standard': 'آمن ومحمي كمعيار أساسي',
  'Try the Builder': 'جرّب أداة البناء',
  'See customer stories': 'شاهد قصص العملاء',
  'Proof in production': 'نتائج حقيقية في الإنتاج',
  'Read the story': 'اقرأ القصة',
  'Hide details': 'إخفاء التفاصيل',
  'Ready to bring your idea to life?': 'هل أنت مستعد لتحويل فكرتك إلى واقع؟',
  'Build now': 'ابنِ الآن',
  'Privacy Policy': 'سياسة الخصوصية',
  'Terms of Service': 'شروط الخدمة',
  'All rights reserved.': 'جميع الحقوق محفوظة.',
  'Create your account': 'أنشئ حسابك',
  'Welcome back': 'مرحبًا بعودتك',
  'Continue with Google': 'المتابعة باستخدام Google',
  'Continue with GitHub': 'المتابعة باستخدام GitHub',
  'Continue with Apple': 'المتابعة باستخدام Apple',
  'Continue': 'متابعة',
  'Already have an account?': 'هل لديك حساب بالفعل؟',
  'Back to Selvix AI Builder': 'العودة إلى Selvix AI Builder',
  'Home': 'الرئيسية',
  'Analytics': 'التحليلات',
  'Search': 'بحث',
  'Projects': 'المشاريع',
  'Recent': 'الأخيرة',
  'All projects': 'كل المشاريع',
  'Starred': 'المميزة بنجمة',
  'AI Builder': 'منشئ الذكاء الاصطناعي',
  'Deployments': 'عمليات النشر',
  'Templates': 'القوالب',
  'Usage & Credits': 'الاستخدام والرصيد',
  'Plans & Pricing': 'الخطط والأسعار',
  'Settings': 'الإعدادات',
  'Display Language': 'لغة العرض',
  'Appearance': 'المظهر',
  'Help & Support': 'المساعدة والدعم',
  'Admin Panel': 'لوحة الإدارة',
  'Log out': 'تسجيل الخروج',
  'Language': 'اللغة',
  'Select language': 'اختر اللغة',
  'Search 77 languages...': 'ابحث في 77 لغة...',
  'Close': 'إغلاق',
  'Save': 'حفظ',
  'Cancel': 'إلغاء',
  'Delete': 'حذف',
  'My projects': 'مشاريعي',
  'Browse all': 'تصفح الكل',
};

const ES_DICTIONARY: PhraseDict = {
  'Solutions': 'Soluciones',
  'Capabilities': 'Capacidades',
  'Community': 'Comunidad',
  'Pricing': 'Precios',
  'Security': 'Seguridad',
  'Log in': 'Iniciar sesión',
  'Get started': 'Comenzar',
  'Resources': 'Recursos',
  'Build something remarkable': 'Construye algo extraordinario',
  'Bring a new product, online store, internal tool, or entire business portal to life with Selvix AI Builder.':
    'Da vida a un nuevo producto, tienda online, herramienta interna o portal empresarial completo con Selvix AI Builder.',
  'Describe the website or app you want to build...': 'Describe el sitio web o aplicación que quieres crear...',
  'Build': 'Construir',
  'Plan': 'Planificar',
  'One platform.': 'Una plataforma.',
  'Endless possibilities.': 'Posibilidades infinitas.',
  'View templates': 'Ver plantillas',
  'Payments, ready locally and globally': 'Pagos listos local y globalmente',
  'Native hosting & custom domains': 'Alojamiento nativo y dominios propios',
  'Safe and secure, as standard': 'Seguro y protegido de serie',
  'Try the Builder': 'Probar el constructor',
  'Ready to bring your idea to life?': '¿Listo para hacer realidad tu idea?',
  'Build now': 'Construir ahora',
  'Privacy Policy': 'Política de privacidad',
  'Terms of Service': 'Términos de servicio',
  'All rights reserved.': 'Todos los derechos reservados.',
  'Create your account': 'Crea tu cuenta',
  'Welcome back': 'Bienvenido de nuevo',
  'Continue with Google': 'Continuar con Google',
  'Continue with GitHub': 'Continuar con GitHub',
  'Continue with Apple': 'Continuar con Apple',
  'Continue': 'Continuar',
  'Back to Selvix AI Builder': 'Volver a Selvix AI Builder',
  'Home': 'Inicio',
  'Analytics': 'Analítica',
  'Search': 'Buscar',
  'Projects': 'Proyectos',
  'Recent': 'Recientes',
  'All projects': 'Todos los proyectos',
  'Starred': 'Destacados',
  'AI Builder': 'Constructor IA',
  'Deployments': 'Despliegues',
  'Templates': 'Plantillas',
  'Usage & Credits': 'Uso y créditos',
  'Plans & Pricing': 'Planes y precios',
  'Settings': 'Configuración',
  'Appearance': 'Apariencia',
  'Help & Support': 'Ayuda y soporte',
  'Admin Panel': 'Panel de Admin',
  'Log out': 'Cerrar sesión',
  'Language': 'Idioma',
  'Select language': 'Seleccionar idioma',
  'Search 77 languages...': 'Buscar entre 77 idiomas...',
  'Close': 'Cerrar',
  'Save': 'Guardar',
  'Cancel': 'Cancelar',
  'Delete': 'Eliminar',
  'My projects': 'Mis proyectos',
  'Browse all': 'Ver todo',
};

const PT_DICTIONARY: PhraseDict = {
  'Solutions': 'Soluções',
  'Capabilities': 'Recursos',
  'Community': 'Comunidade',
  'Pricing': 'Preços',
  'Security': 'Segurança',
  'Log in': 'Entrar',
  'Get started': 'Começar',
  'Resources': 'Recursos',
  'Build something remarkable': 'Construa algo extraordinário',
  'Bring a new product, online store, internal tool, or entire business portal to life with Selvix AI Builder.':
    'Dê vida a um novo produto, loja online, ferramenta interna ou portal completo com o Selvix AI Builder.',
  'Describe the website or app you want to build...': 'Descreva o site ou aplicativo que deseja criar...',
  'Build': 'Construir',
  'Plan': 'Planejar',
  'One platform.': 'Uma plataforma.',
  'Endless possibilities.': 'Possibilidades infinitas.',
  'View templates': 'Ver modelos',
  'Ready to bring your idea to life?': 'Pronto para dar vida à sua ideia?',
  'Build now': 'Construir agora',
  'Privacy Policy': 'Política de Privacidade',
  'Terms of Service': 'Termos de Serviço',
  'All rights reserved.': 'Todos os direitos reservados.',
  'Create your account': 'Crie sua conta',
  'Welcome back': 'Bem-vindo de volta',
  'Continue with Google': 'Continuar com Google',
  'Continue with GitHub': 'Continuar com GitHub',
  'Continue with Apple': 'Continuar com Apple',
  'Continue': 'Continuar',
  'Home': 'Início',
  'Analytics': 'Análises',
  'Search': 'Pesquisar',
  'Projects': 'Projetos',
  'Recent': 'Recentes',
  'All projects': 'Todos os projetos',
  'Starred': 'Favoritos',
  'AI Builder': 'Construtor IA',
  'Deployments': 'Implantações',
  'Templates': 'Modelos',
  'Usage & Credits': 'Uso e créditos',
  'Plans & Pricing': 'Planos e preços',
  'Settings': 'Configurações',
  'Appearance': 'Aparência',
  'Help & Support': 'Ajuda e suporte',
  'Admin Panel': 'Painel Admin',
  'Log out': 'Sair',
  'Language': 'Idioma',
  'Select language': 'Selecionar idioma',
  'Search 77 languages...': 'Pesquisar 77 idiomas...',
  'Close': 'Fechar',
};

const DE_DICTIONARY: PhraseDict = {
  'Solutions': 'Lösungen',
  'Capabilities': 'Funktionen',
  'Community': 'Community',
  'Pricing': 'Preise',
  'Security': 'Sicherheit',
  'Log in': 'Anmelden',
  'Get started': 'Loslegen',
  'Resources': 'Ressourcen',
  'Build something remarkable': 'Erschaffe etwas Besonderes',
  'Describe the website or app you want to build...': 'Beschreibe die Website oder App, die du erstellen möchtest...',
  'Build': 'Erstellen',
  'Plan': 'Planen',
  'One platform.': 'Eine Plattform.',
  'Endless possibilities.': 'Unendliche Möglichkeiten.',
  'View templates': 'Vorlagen ansehen',
  'Ready to bring your idea to life?': 'Bereit, deine Idee zum Leben zu erwecken?',
  'Build now': 'Jetzt erstellen',
  'Privacy Policy': 'Datenschutz',
  'Terms of Service': 'Nutzungsbedingungen',
  'All rights reserved.': 'Alle Rechte vorbehalten.',
  'Create your account': 'Konto erstellen',
  'Welcome back': 'Willkommen zurück',
  'Continue with Google': 'Mit Google fortfahren',
  'Continue with GitHub': 'Mit GitHub fortfahren',
  'Continue with Apple': 'Mit Apple fortfahren',
  'Continue': 'Weiter',
  'Home': 'Startseite',
  'Analytics': 'Analytik',
  'Search': 'Suchen',
  'Projects': 'Projekte',
  'Recent': 'Zuletzt',
  'All projects': 'Alle Projekte',
  'Starred': 'Markiert',
  'AI Builder': 'KI-Builder',
  'Deployments': 'Bereitstellungen',
  'Templates': 'Vorlagen',
  'Usage & Credits': 'Nutzung & Credits',
  'Plans & Pricing': 'Pläne & Preise',
  'Settings': 'Einstellungen',
  'Appearance': 'Darstellung',
  'Help & Support': 'Hilfe & Support',
  'Admin Panel': 'Admin-Bereich',
  'Log out': 'Abmelden',
  'Language': 'Sprache',
  'Select language': 'Sprache wählen',
  'Search 77 languages...': '77 Sprachen durchsuchen...',
  'Close': 'Schließen',
};

const ZH_DICTIONARY: PhraseDict = {
  'Solutions': '解决方案',
  'Capabilities': '核心能力',
  'Community': '社区',
  'Pricing': '定价',
  'Security': '安全',
  'Log in': '登录',
  'Get started': '立即开始',
  'Resources': '资源',
  'Build something remarkable': '打造非凡应用',
  'Describe the website or app you want to build...': '描述您想构建的网站或应用...',
  'Build': '构建',
  'Plan': '规划',
  'One platform.': '一个平台。',
  'Endless possibilities.': '无限可能。',
  'View templates': '查看模板',
  'Ready to bring your idea to life?': '准备好把您的想法变为现实了吗？',
  'Build now': '立即构建',
  'Privacy Policy': '隐私政策',
  'Terms of Service': '服务条款',
  'All rights reserved.': '保留所有权利。',
  'Create your account': '创建您的账户',
  'Welcome back': '欢迎回来',
  'Continue with Google': '使用 Google 继续',
  'Continue with GitHub': '使用 GitHub 继续',
  'Continue with Apple': '使用 Apple 继续',
  'Continue': '继续',
  'Home': '首页',
  'Analytics': '分析',
  'Search': '搜索',
  'Projects': '项目',
  'Recent': '最近',
  'All projects': '所有项目',
  'Starred': '已收藏',
  'AI Builder': 'AI 构建器',
  'Deployments': '部署',
  'Templates': '模板',
  'Usage & Credits': '用量与额度',
  'Plans & Pricing': '方案与定价',
  'Settings': '设置',
  'Appearance': '外观',
  'Help & Support': '帮助与支持',
  'Admin Panel': '管理后台',
  'Log out': '退出登录',
  'Language': '语言',
  'Select language': '选择语言',
  'Search 77 languages...': '搜索 77 种语言...',
  'Close': '关闭',
};

const HI_DICTIONARY: PhraseDict = {
  'Solutions': 'समाधान',
  'Capabilities': 'क्षमताएं',
  'Community': 'समुदाय',
  'Pricing': 'मूल्य निर्धारण',
  'Security': 'सुरक्षा',
  'Log in': 'लॉग इन करें',
  'Get started': 'शुरू करें',
  'Resources': 'संसाधन',
  'Build something remarkable': 'कुछ अद्भुत बनाएं',
  'Describe the website or app you want to build...': 'उस वेबसाइट या ऐप का वर्णन करें जिसे आप बनाना चाहते हैं...',
  'Build': 'बनाएं',
  'Plan': 'योजना',
  'One platform.': 'एक मंच।',
  'Endless possibilities.': 'अनंत संभावनाएं।',
  'View templates': 'टेम्पलेट देखें',
  'Ready to bring your idea to life?': 'क्या आप अपने विचार को साकार करने के लिए तैयार हैं?',
  'Build now': 'अभी बनाएं',
  'Privacy Policy': 'गोपनीयता नीति',
  'Terms of Service': 'सेवा की शर्तें',
  'All rights reserved.': 'सर्वाधिकार सुरक्षित।',
  'Create your account': 'अपना खाता बनाएं',
  'Welcome back': 'वापसी पर स्वागत है',
  'Continue with Google': 'Google से जारी रखें',
  'Continue with GitHub': 'GitHub से जारी रखें',
  'Continue with Apple': 'Apple से जारी रखें',
  'Continue': 'जारी रखें',
  'Home': 'होम',
  'Analytics': 'विश्लेषण',
  'Search': 'खोजें',
  'Projects': 'प्रोजेक्ट्स',
  'Recent': 'हाल ही के',
  'All projects': 'सभी प्रोजेक्ट्स',
  'Starred': 'स्टार किए गए',
  'AI Builder': 'AI बिल्डर',
  'Deployments': 'डिप्लॉयमेंट्स',
  'Templates': 'टेम्पलेट्स',
  'Usage & Credits': 'उपयोग और क्रेडिट',
  'Plans & Pricing': 'प्लान और मूल्य',
  'Settings': 'सेटिंग्स',
  'Appearance': 'दिखावट',
  'Help & Support': 'सहायता',
  'Admin Panel': 'एडमिन पैनल',
  'Log out': 'लॉग आउट',
  'Language': 'भाषा',
  'Select language': 'भाषा चुनें',
  'Search 77 languages...': '77 भाषाओं में खोजें...',
  'Close': 'बंद करें',
};

/**
 * Compact core phrase sets (14 essential keys) for all remaining languages so EVERY one of the 77
 * languages gives instant visible UI feedback offline before dynamic browser/server translation completes.
 * Tuple order:
 * [0]=Solutions, [1]=Pricing, [2]=Security, [3]=Log in, [4]=Get started,
 * [5]=Build something remarkable, [6]=One platform., [7]=Endless possibilities.,
 * [8]=Privacy Policy, [9]=Terms of Service, [10]=All rights reserved.,
 * [11]=Home, [12]=Settings, [13]=Language
 */
const COMPACT_CORE_PACK: Record<string, [string, string, string, string, string, string, string, string, string, string, string, string, string, string]> = {
  af: ['Oplossings', 'Pryse', 'Sekuriteit', 'Meld aan', 'Begin nou', 'Bou iets merkwaardigs', 'Een platform.', 'Eindelose moontlikhede.', 'Privaatheidsbeleid', 'Diensbepalings', 'Alle regte voorbehou.', 'Tuis', 'Instellings', 'Taal'],
  sq: ['Zgjidhje', 'Çmimet', 'Siguria', 'Hyr', 'Fillo tani', 'Ndërto diçka të jashtëzakonshme', 'Një platformë.', 'Mundësi të pafundme.', 'Politika e privatësisë', 'Kushtet e shërbimit', 'Të gjitha të drejtat e rezervuara.', 'Kreu', 'Cilësimet', 'Gjuha'],
  am: ['መፍትሄዎች', 'ዋጋ', 'ደህንነት', 'ግባ', 'ጀምር', 'አስደናቂ ነገር ይገንቡ', 'አንድ መድረክ።', 'ማለቂያ የሌላቸው እድሎች።', 'የግላዊነት ፖሊሲ', 'የአገልግሎት ውሎች', 'መብቱ በህግ የተጠበቀ ነው።', 'መነሻ', 'ቅንብሮች', 'ቋንቋ'],
  hy: ['Լուծումներ', 'Գներ', 'Անվտանգություն', 'Մուտք', 'Սկսել', 'Ստեղծեք ինչ-որ առանձնահատուկ', 'Մեկ հարթակ։', 'Անսահման հնարավորություններ։', 'Գաղտնիության քաղաքականություն', 'Օգտագործման պայմաններ', 'Բոլոր իրավունքները պաշտպանված են։', 'Գլխավոր', 'Կարգավորումներ', 'Լեզու'],
  az: ['Həllər', 'Qiymətlər', 'Təhlükəsizlik', 'Daxil ol', 'Başla', 'Fərqli bir şey yarat', 'Bir platforma.', 'Sonsuz imkanlar.', 'Məxfilik siyasəti', 'Xidmət şərtləri', 'Bütün hüquqlar qorunur.', 'Ana səhifə', 'Ayarlar', 'Dil'],
  eu: ['Irtenbideak', 'Prezioak', 'Segurtasuna', 'Hasi saioa', 'Hasi', 'Eraiki zerbait aparta', 'Plataforma bakarra.', 'Aukera amaigabeak.', 'Pribatutasun politika', 'Zerbitzu baldintzak', 'Eskubide guztiak erreserbatuta.', 'Hasiera', 'Ezarpenak', 'Hizkuntza'],
  be: ['Рашэнні', 'Цэны', 'Бяспека', 'Увайсці', 'Пачаць', 'Стварыце нешта адметнае', 'Адна платформа.', 'Бязмежныя магчымасці.', 'Палітыка прыватнасці', 'Умовы карыстання', 'Усе правы абаронены.', 'Галоўная', 'Налады', 'Мова'],
  bn: ['সমাধান', 'মূল্য', 'নিরাপত্তা', 'লগ ইন', 'শুরু করুন', 'অসাধারণ কিছু তৈরি করুন', 'একটি প্ল্যাটফর্ম।', 'অসীম সম্ভাবনা।', 'গোপনীয়তা নীতি', 'সেবার শর্তাবলী', 'সর্বস্বত্ব সংরক্ষিত।', 'হোম', 'সেটিংস', 'ভাষা'],
  bs: ['Rješenja', 'Cijene', 'Sigurnost', 'Prijava', 'Započni', 'Izgradi nešto izuzetno', 'Jedna platforma.', 'Beskrajne mogućnosti.', 'Politika privatnosti', 'Uslovi korištenja', 'Sva prava zadržana.', 'Početna', 'Postavke', 'Jezik'],
  bg: ['Решения', 'Цени', 'Сигурност', 'Вход', 'Започнете', 'Създайте нещо забележително', 'Една платформа.', 'Безкрайни възможности.', 'Политика за поверителност', 'Условия за ползване', 'Всички права запазени.', 'Начало', 'Настройки', 'Език'],
  my: ['ဖြေရှင်းချက်များ', 'စျေးနှုန်း', 'လုံခြုံရေး', 'ဝင်မည်', 'စတင်မည်', 'ထူးခြားသောအရာတစ်ခု တည်ဆောက်ပါ', 'ပလက်ဖောင်းတစ်ခု။', 'အဆုံးမဲ့အခွင့်အလမ်းများ။', 'ကိုယ်ရေးအချက်အလက်မူဝါဒ', 'ဝန်ဆောင်မှုစည်းမျဉ်းများ', 'မူပိုင်ခွင့်အားလုံးရယူထားသည်။', 'ပင်မ', 'ဆက်တင်များ', 'ဘာသာစကား'],
  ca: ['Solucions', 'Preus', 'Seguretat', 'Inicia sessió', 'Comença', 'Crea alguna cosa extraordinària', 'Una plataforma.', 'Possibilitats infinites.', 'Política de privadesa', 'Condicions del servei', 'Tots els drets reservats.', 'Inici', 'Configuració', 'Idioma'],
  hr: ['Rješenja', 'Cijene', 'Sigurnost', 'Prijava', 'Započni', 'Izgradi nešto iznimno', 'Jedna platforma.', 'Beskrajne mogućnosti.', 'Pravila privatnosti', 'Uvjeti korištenja', 'Sva prava pridržana.', 'Početna', 'Postavke', 'Jezik'],
  cs: ['Řešení', 'Ceník', 'Bezpečnost', 'Přihlásit se', 'Začít', 'Vytvořte něco výjimečného', 'Jedna platforma.', 'Nekonečné možnosti.', 'Zásady ochrany osobních údajů', 'Podmínky služby', 'Všechna práva vyhrazena.', 'Domů', 'Nastavení', 'Jazyk'],
  da: ['Løsninger', 'Priser', 'Sikkerhed', 'Log ind', 'Kom i gang', 'Byg noget bemærkelsesværdigt', 'Én platform.', 'Uendelige muligheder.', 'Privatlivspolitik', 'Servicevilkår', 'Alle rettigheder forbeholdes.', 'Hjem', 'Indstillinger', 'Sprog'],
  nl: ['Oplossingen', 'Prijzen', 'Beveiliging', 'Inloggen', 'Aan de slag', 'Bouw iets opmerkelijks', 'Eén platform.', 'Eindeloze mogelijkheden.', 'Privacybeleid', 'Servicevoorwaarden', 'Alle rechten voorbehouden.', 'Home', 'Instellingen', 'Taal'],
  et: ['Lahendused', 'Hinnakiri', 'Turvalisus', 'Logi sisse', 'Alusta', 'Loo midagi erakordset', 'Üks platvorm.', 'Lõputud võimalused.', 'Privaatsuspoliitika', 'Kasutustingimused', 'Kõik õigused kaitstud.', 'Avaleht', 'Seaded', 'Keel'],
  fil: ['Solusyon', 'Presyo', 'Seguridad', 'Mag-log in', 'Magsimula', 'Bumuo ng kahanga-hanga', 'Isang plataporma.', 'Walang katapusang posibilidad.', 'Patakaran sa Privacy', 'Mga Tuntunin ng Serbisyo', 'Nakalaan ang lahat ng karapatan.', 'Home', 'Mga Setting', 'Wika'],
  fi: ['Ratkaisut', 'Hinnoittelu', 'Turvallisuus', 'Kirjaudu', 'Aloita', 'Rakenna jotain merkittävää', 'Yksi alusta.', 'Loputtomat mahdollisuudet.', 'Tietosuojakäytäntö', 'Käyttöehdot', 'Kaikki oikeudet pidätetään.', 'Etusivu', 'Asetukset', 'Kieli'],
  ka: ['გადაწყვეტილებები', 'ფასები', 'უსაფრთხოება', 'შესვლა', 'დაწყება', 'შექმენი გამორჩეული პროდუქტი', 'ერთი პლატფორმა.', 'უსაზღვრო შესაძლებლობები.', 'კონფიდენციალურობის პოლიტიკა', 'მომსახურების პირობები', 'ყველა უფლება დაცულია.', 'მთავარი', 'პარამეტრები', 'ენა'],
  el: ['Λύσεις', 'Τιμές', 'Ασφάλεια', 'Σύνδεση', 'Ξεκινήστε', 'Χτίστε κάτι ξεχωριστό', 'Μία πλατφόρμα.', 'Ατελείωτες δυνατότητες.', 'Πολιτική απορρήτου', 'Όροι υπηρεσίας', 'Με επιφύλαξη παντός δικαιώματος.', 'Αρχική', 'Ρυθμίσεις', 'Γλώσσα'],
  gu: ['ઉકેલો', 'કિંમત', 'સુરક્ષા', 'લૉગ ઇન', 'શરૂ કરો', 'કંઈક અદ્ભુત બનાવો', 'એક પ્લેટફોર્મ.', 'અનંત શક્યતાઓ.', 'ગોપનીયતા નીતિ', 'સેવાની શરતો', 'બધા હકો અમારી પાસે રાખેલા છે.', 'હોમ', 'સેટિંગ્સ', 'ભાષા'],
  ha: ['Magani', 'Farashi', 'Tsaro', 'Shiga', 'Fara yanzu', 'Gina wani abu na musamman', 'Dandali ɗaya.', 'Dama marasa iyaka.', 'Dokar Sirri', 'Sharuddan Sabis', 'An tanadi duka haƙƙoƙi.', 'Gida', 'Saituna', 'Harshe'],
  he: ['פתרונות', 'תמחור', 'אבטחה', 'התחברות', 'התחילו עכשיו', 'בנו משהו יוצא דופן', 'פלטפורמה אחת.', 'אפשרויות אינסופיות.', 'מדיניות פרטיות', 'תנאי שימוש', 'כל הזכויות שמורות.', 'בית', 'הגדרות', 'שפה'],
  hu: ['Megoldások', 'Árazás', 'Biztonság', 'Bejelentkezés', 'Kezdés', 'Építs valami rendkívülit', 'Egy platform.', 'Végtelen lehetőségek.', 'Adatvédelmi irányelvek', 'Szolgáltatási feltételek', 'Minden jog fenntartva.', 'Főoldal', 'Beállítások', 'Nyelv'],
  is: ['Lausnir', 'Verðlagning', 'Öryggi', 'Innskráning', 'Byrja', 'Byggðu eitthvað einstakt', 'Einn vettvangur.', 'Endalausir möguleikar.', 'Persónuverndarstefna', 'Þjónustuskilmálar', 'Öll réttindi áskilin.', 'Heim', 'Stillingar', 'Tungumál'],
  id: ['Solusi', 'Harga', 'Keamanan', 'Masuk', 'Mulai sekarang', 'Bangun sesuatu yang luar biasa', 'Satu platform.', 'Kemungkinan tanpa batas.', 'Kebijakan Privasi', 'Ketentuan Layanan', 'Hak cipta dilindungi.', 'Beranda', 'Pengaturan', 'Bahasa'],
  ga: ['Réitigh', 'Praghsáil', 'Slándáil', 'Logáil isteach', 'Tosaigh', 'Tóg rud éigin iontach', 'Ardán amháin.', 'Féidearthachtaí gan teorainn.', 'Polasaí Príobháideachais', 'Téarmaí Seirbhíse', 'Gach ceart ar cosaint.', 'Baile', 'Socruithe', 'Teanga'],
  it: ['Soluzioni', 'Prezzi', 'Sicurezza', 'Accedi', 'Inizia ora', 'Costruisci qualcosa di straordinario', 'Una piattaforma.', 'Possibilità infinite.', 'Informativa sulla privacy', 'Termini di servizio', 'Tutti i diritti riservati.', 'Home', 'Impostazioni', 'Lingua'],
  ja: ['ソリューション', '料金', 'セキュリティ', 'ログイン', '始める', '素晴らしいプロダクトを構築しよう', 'ひとつのプラットフォーム。', '無限の可能性。', 'プライバシーポリシー', '利用規約', '無断転載を禁じます。', 'ホーム', '設定', '言語'],
  kn: ['ಪರಿಹಾರಗಳು', 'ಬೆಲೆಗಳು', 'ಭದ್ರತೆ', 'ಲಾಗಿನ್', 'ಪ್ರಾರಂಭಿಸಿ', 'ಅದ್ಭುತವಾದುದನ್ನು ನಿರ್ಮಿಸಿ', 'ಒಂದು ವೇದಿಕೆ.', 'ಅನಂತ ಸಾಧ್ಯತೆಗಳು.', 'ಗೌಪ್ಯತಾ ನೀತಿ', 'ಸೇವಾ ನಿಯಮಗಳು', 'ಎಲ್ಲ ಹಕ್ಕುಗಳು ಕಾಯ್ದಿರಿಸಲಾಗಿದೆ.', 'ಮುಖಪುಟ', 'ಸೆಟ್ಟಿಂಗ್‌ಗಳು', 'ಭಾಷೆ'],
  kk: ['Шешімдер', 'Бағалар', 'Қауіпсіздік', 'Кіру', 'Бастау', 'Ерекше жоба жасаңыз', 'Бір платформа.', 'Шексіз мүмкіндіктер.', 'Құпиялық саясаты', 'Қызмет шарттары', 'Барлық құқықтар қорғалған.', 'Басты бет', 'Баптаулар', 'Тіл'],
  km: ['ដំណោះស្រាយ', 'តម្លៃ', 'សុវត្ថិភាព', 'ចូលគណនី', 'ចាប់ផ្តើម', 'បង្កើតអ្វីដែលអស្ចារ្យ', 'វេទិកាតែមួយ។', 'លទ្ធភាពគ្មានដែនកំណត់។', 'គោលការណ៍ឯកជនភាព', 'លក្ខខណ្ឌសេវាកម្ម', 'រក្សាសិទ្ធិគ្រប់យ៉ាង។', 'ទំព័រដើម', 'ការកំណត់', 'ភាសា'],
  ko: ['솔루션', '요금제', '보안', '로그인', '시작하기', '놀라운 서비스를 만들어 보세요', '하나의 플랫폼.', '무한한 가능성.', '개인정보 처리방침', '이용약관', '모든 권리 보유.', '홈', '설정', '언어'],
  ku: ['Çareserî', 'Biha', 'Ewlehî', 'Têkeve', 'Dest pê bike', 'Tiştekî bêhempa ava bike', 'Yek platform.', 'Derfetên bêdawî.', 'Siyaseta Nepenîtiyê', 'Mercên Xizmetê', 'Hemî maf parastî ne.', 'Serî', 'Mîheng', 'Ziman'],
  lo: ['ວິທີແກ້ໄຂ', 'ລາຄາ', 'ຄວາມປອດໄພ', 'ເຂົ້າສູ່ລະບົບ', 'ເລີ່ມຕົ້ນ', 'ສ້າງສິ່ງທີ່ໂດດເດັ່ນ', 'ແພລດຟອມດຽວ.', 'ຄວາມເປັນໄປໄດ້ທີ່ບໍ່ມີຂີດຈຳກັດ.', 'ນະໂຍບາຍຄວາມເປັນສ່ວນຕົວ', 'ເງື່ອນໄຂການໃຫ້ບໍລິການ', 'ສະຫງວນລິຂະສິດທັງໝົດ.', 'ໜ້າຫຼັກ', 'ການຕັ້ງຄ່າ', 'ພາສາ'],
  lv: ['Risinājumi', 'Cenas', 'Drošība', 'Ielogoties', 'Sākt', 'Izveido ko izcilu', 'Viena platforma.', 'Bezgalīgas iespējas.', 'Privātuma politika', 'Pakalpojuma noteikumi', 'Visas tiesības aizsargātas.', 'Sākums', 'Iestatījumi', 'Valoda'],
  lt: ['Sprendimai', 'Kainos', 'Saugumas', 'Prisijungti', 'Pradėti', 'Sukurkite ką nors ypatingo', 'Viena platforma.', 'Neribotos galimybės.', 'Privatumo politika', 'Paslaugų teikimo sąlygos', 'Visos teisės saugomos.', 'Pradžia', 'Nustatymai', 'Kalba'],
  mk: ['Решенија', 'Цени', 'Безбедност', 'Најава', 'Започни', 'Изгради нешто извонредно', 'Една платформа.', 'Бескрајни можности.', 'Политика за приватност', 'Услови за користење', 'Сите права се задржани.', 'Дома', 'Поставки', 'Јазик'],
  ms: ['Penyelesaian', 'Harga', 'Keselamatan', 'Log masuk', 'Mula sekarang', 'Bina sesuatu yang luar biasa', 'Satu platform.', 'Kemungkinan tanpa had.', 'Dasar Privasi', 'Syarat Perkhidmatan', 'Hak cipta terpelihara.', 'Utama', 'Tetapan', 'Bahasa'],
  ml: ['പരിഹാരങ്ങൾ', 'വിലനിർണ്ണയം', 'സുരക്ഷ', 'ലോഗിൻ', 'ആരംഭിക്കുക', 'അതിശയകരമായ ഒന്ന് നിർമ്മിക്കൂ', 'ഒരു പ്ലാറ്റ്‌ഫോം.', 'അനന്തമായ സാധ്യതകൾ.', 'സ്വകാര്യതാ നയം', 'സേവന നിബന്ധനകൾ', 'എല്ലാ അവകാശങ്ങളും നിക്ഷിപ്തം.', 'ഹോം', 'ക്രമീകരണങ്ങൾ', 'ഭാഷ'],
  mr: ['उपाय', 'किंमत', 'सुरक्षा', 'लॉग इन', 'सुरू करा', 'काहीतरी विलक्षण तयार करा', 'एक प्लॅटफॉर्म.', 'अमर्याद शक्यता.', 'गोपनीयता धोरण', 'सेवा अटी', 'सर्व हक्क राखीव.', 'मुख्यपृष्ठ', 'सेटिंग्ज', 'भाषा'],
  mn: ['Шийдэл', 'Үнэ', 'Аюулгүй байдал', 'Нэвтрэх', 'Эхлэх', 'Онцгой зүйл бүтээгээрэй', 'Нэг платформ.', 'Хязгааргүй боломж.', 'Нууцлалын бодлого', 'Үйлчилгээний нөхцөл', 'Бүх эрх хуулиар хамгаалагдсан.', 'Нүүр', 'Тохиргоо', 'Хэл'],
  ne: ['समाधानहरू', 'मूल्य', 'सुरक्षा', 'लग इन', 'सुरु गर्नुहोस्', 'केही अद्भुत बनाउनुहोस्', 'एउटा प्लेटफर्म।', 'असीमित सम्भावनाहरू।', 'गोपनीयता नीति', 'सेवाका सर्तहरू', 'सबै अधिकार सुरक्षित।', 'गृहपृष्ठ', 'सेटिङहरू', 'भाषा'],
  no: ['Løsninger', 'Priser', 'Sikkerhet', 'Logg inn', 'Kom i gang', 'Bygg noe bemerkelsesverdig', 'Én plattform.', 'Uendelige muligheter.', 'Personvernerklæring', 'Tjenestevilkår', 'Alle rettigheter forbeholdt.', 'Hjem', 'Innstillinger', 'Språk'],
  ps: ['حل لارې', 'بیې', 'امنیت', 'ننوتل', 'پیل کړئ', 'یو بې ساري شی جوړ کړئ', 'یو پلیټفارم.', 'بې پایه امکانات.', 'د محرمیت تګلاره', 'د خدماتو شرایط', 'ټول حقوق خوندي دي.', 'کور', 'تنظیمات', 'ژبه'],
  fa: ['راه‌حل‌ها', 'قیمت‌گذاری', 'امنیت', 'ورود', 'شروع کنید', 'چیزی شگفت‌انگیز بسازید', 'یک پلتفرم.', 'امکانات بی‌پایان.', 'سیاست حفظ حریم خصوصی', 'شرایط خدمات', 'تمامی حقوق محفوظ است.', 'خانه', 'تنظیمات', 'زبان'],
  pl: ['Rozwiązania', 'Cennik', 'Bezpieczeństwo', 'Zaloguj się', 'Rozpocznij', 'Zbuduj coś niezwykłego', 'Jedna platforma.', 'Nieskończone możliwości.', 'Polityka prywatności', 'Warunki korzystania', 'Wszelkie prawa zastrzeżone.', 'Start', 'Ustawienia', 'Język'],
  pa: ['ਹੱਲ', 'ਕੀਮਤਾਂ', 'ਸੁਰੱਖਿਆ', 'ਲੌਗ ਇਨ', 'ਸ਼ੁਰੂ ਕਰੋ', 'ਕੁਝ ਸ਼ਾਨਦਾਰ ਬਣਾਓ', 'ਇੱਕ ਪਲੇਟਫਾਰਮ।', 'ਬੇਅੰਤ ਸੰਭਾਵਨਾਵਾਂ।', 'ਗੋਪਨੀਯਤਾ ਨੀਤੀ', 'ਸੇਵਾ ਦੀਆਂ ਸ਼ਰਤਾਂ', 'ਸਾਰੇ ਹੱਕ ਰਾਖਵੇਂ ਹਨ।', 'ਹੋਮ', 'ਸੈਟਿੰਗਾਂ', 'ਭਾਸ਼ਾ'],
  ro: ['Soluții', 'Prețuri', 'Securitate', 'Conectare', 'Începe', 'Construiește ceva remarcabil', 'O singură platformă.', 'Posibilități infinite.', 'Politica de confidențialitate', 'Termeni de utilizare', 'Toate drepturile rezervate.', 'Acasă', 'Setări', 'Limbă'],
  ru: ['Решения', 'Тарифы', 'Безопасность', 'Войти', 'Начать', 'Создайте нечто выдающееся', 'Одна платформа.', 'Безграничные возможности.', 'Политика конфиденциальности', 'Условия использования', 'Все права защищены.', 'Главная', 'Настройки', 'Язык'],
  sr: ['Решења', 'Цене', 'Безбедност', 'Пријава', 'Започни', 'Направите нешто изузетно', 'Једна платформа.', 'Бескрајне могућности.', 'Политика приватности', 'Услови коришћења', 'Сва права задржана.', 'Почетна', 'Подешавања', 'Језик'],
  si: ['විසඳුම්', 'මිල ගණන්', 'ආරක්ෂාව', 'පිවිසෙන්න', 'ආරම්භ කරන්න', 'විශිෂ්ට යමක් ගොඩනඟන්න', 'එක් වේදිකාවක්.', 'අසීමිත හැකියාවන්.', 'පෞද්ගලිකත්ව ප්‍රතිපත්තිය', 'සේවා කොන්දේසි', 'සියලු හිමිකම් ඇවිරිණි.', 'මුල් පිටුව', 'සැකසුම්', 'භාෂාව'],
  sk: ['Riešenia', 'Cenník', 'Bezpečnosť', 'Prihlásiť sa', 'Začať', 'Vytvorte niečo výnimočné', 'Jedna platforma.', 'Nekonečné možnosti.', 'Ochrana osobných údajov', 'Podmienky používania', 'Všetky práva vyhradené.', 'Domov', 'Nastavenia', 'Jazyk'],
  sl: ['Rešitve', 'Cenik', 'Varnost', 'Prijava', 'Začni', 'Zgradite nekaj izjemnega', 'Ena platforma.', 'Neskončne možnosti.', 'Politika zasebnosti', 'Pogoji uporabe', 'Vse pravice pridržane.', 'Domov', 'Nastavitve', 'Jezik'],
  so: ['Xalal', 'Qiimaha', 'Amniga', 'Gal', 'Bilow', 'Dhis wax cajiib ah', 'Hal madal.', 'Fursado aan dhammaad lahayn.', 'Siyaasadda Asturnaanta', 'Shuruudaha Adeegga', 'Xuquuqda oo dhan way xifdisan tahay.', 'Bogga hore', 'Dejinta', 'Luqadda'],
  sv: ['Lösningar', 'Priser', 'Säkerhet', 'Logga in', 'Kom igång', 'Bygg något enastående', 'En plattform.', 'Oändliga möjligheter.', 'Integritetspolicy', 'Användarvillkor', 'Alla rättigheter förbehållna.', 'Hem', 'Inställningar', 'Språk'],
  ta: ['தீர்வுகள்', 'விலை', 'பாதுகாப்பு', 'உள்நுழைக', 'தொடங்குங்கள்', 'சிறப்பான ஒன்றை உருவாக்குங்கள்', 'ஒரே தளம்.', 'எல்லையற்ற வாய்ப்புகள்.', 'தனியுரிமைக் கொள்கை', 'சேவை விதிமுறைகள்', 'அனைத்து உரிமைகளும் பாதுகாக்கப்பட்டவை.', 'முகப்பு', 'அமைப்புகள்', 'மொழி'],
  te: ['పరిష్కారాలు', 'ధరలు', 'భద్రత', 'లాగిన్', 'ప్రారంభించండి', 'అద్భుతమైనది నిర్మించండి', 'ఒకే వేదిక.', 'అనంత అవకాశాలు.', 'గోప్యతా విధానం', 'సేవా నిబంధనలు', 'అన్ని హక్కులు ప్రత్యేకించబడినవి.', 'హోమ్', 'సెట్టింగ్స్', 'భాష'],
  th: ['โซลูชัน', 'ราคา', 'ความปลอดภัย', 'เข้าสู่ระบบ', 'เริ่มต้นใช้งาน', 'สร้างสรรค์สิ่งที่โดดเด่น', 'แพลตฟอร์มเดียว', 'ความเป็นไปได้ไม่รู้จบ', 'นโยบายความเป็นส่วนตัว', 'ข้อกำหนดการใช้งาน', 'สงวนลิขสิทธิ์ทั้งหมด', 'หน้าหลัก', 'การตั้งค่า', 'ภาษา'],
  tr: ['Çözümler', 'Fiyatlandırma', 'Güvenlik', 'Giriş yap', 'Başla', 'Olağanüstü bir şey inşa et', 'Tek platform.', 'Sınırsız olasılık.', 'Gizlilik Politikası', 'Hizmet Şartları', 'Tüm hakları saklıdır.', 'Ana Sayfa', 'Ayarlar', 'Dil'],
  uk: ['Рішення', 'Тарифи', 'Безпека', 'Увійти', 'Почати', 'Створіть щось видатне', 'Одна платформа.', 'Безмежні можливості.', 'Політика конфіденційності', 'Умови використання', 'Усі права захищено.', 'Головна', 'Налаштування', 'Мова'],
  ur: ['حل', 'قیمتیں', 'سیکیورٹی', 'لاگ ان', 'شروع کریں', 'کچھ شاندار بنائیں', 'ایک پلیٹ فارم۔', 'لامحدود امکانات۔', 'رازداری کی پالیسی', 'سروس کی شرائط', 'جملہ حقوق محفوظ ہیں۔', 'ہوم', 'ترتیبات', 'زبان'],
  uz: ['Yechimlar', 'Narxlar', 'Xavfsizlik', 'Kirish', 'Boshlash', 'Ajoyib loyiha yarating', 'Bitta platforma.', 'Cheksiz imkoniyatlar.', 'Maxfiylik siyosati', 'Xizmat shartlari', 'Barcha huquqlar himoyalangan.', 'Bosh sahifa', 'Sozlamalar', 'Til'],
  vi: ['Giải pháp', 'Bảng giá', 'Bảo mật', 'Đăng nhập', 'Bắt đầu', 'Xây dựng điều tuyệt vời', 'Một nền tảng.', 'Khả năng vô tận.', 'Chính sách bảo mật', 'Điều khoản dịch vụ', 'Bảo lưu mọi quyền.', 'Trang chủ', 'Cài đặt', 'Ngôn ngữ'],
  cy: ['Datrysiadau', 'Prisio', 'Diogelwch', 'Mewngofnodi', 'Dechrau', 'Adeiladwch rywbeth rhyfeddol', 'Un llwyfan.', 'Posibiliadau diddiwedd.', 'Polisi Preifatrwydd', 'Telerau Gwasanaeth', 'Cedwir pob hawl.', 'Cartref', 'Gosodiadau', 'Iaith'],
  yo: ['Àwọn ìdáhùn', 'Ìdíyelé', 'Ààbò', 'Wọlé', 'Bẹ̀rẹ̀ báyìí', 'Kọ́ ohun àrà ọ̀tọ̀', 'Pẹpẹ kan.', 'Ànfààní àìlópin.', 'Ìlànà Àṣírí', 'Àwọn Òfin Iṣẹ́', 'Gbogbo ẹ̀tọ́ wà ní ìpamọ́.', 'Ilé', 'Ètò', 'Èdè'],
  zu: ['Izixazululo', 'Amanani', 'Ukuphepha', 'Ngena', 'Qala manje', 'Yakha okuthile okuhle kakhulu', 'Inkundla eyodwa.', 'Amathuba angenamkhawulo.', 'Inqubomgomo Yobumfihlo', 'Imigomo Yesevisi', 'Wonke amalungelo agodliwe.', 'Ikhaya', 'Izilungiselelo', 'Ulimi'],
};

const COMPACT_CORE_KEYS = [
  'Solutions',
  'Pricing',
  'Security',
  'Log in',
  'Get started',
  'Build something remarkable',
  'One platform.',
  'Endless possibilities.',
  'Privacy Policy',
  'Terms of Service',
  'All rights reserved.',
  'Home',
  'Settings',
  'Language',
] as const;

const FULL_DICTIONARIES: Record<string, PhraseDict> = {
  sw: SW_DICTIONARY,
  fr: FR_DICTIONARY,
  ar: AR_DICTIONARY,
  es: ES_DICTIONARY,
  pt: PT_DICTIONARY,
  de: DE_DICTIONARY,
  zh: ZH_DICTIONARY,
  hi: HI_DICTIONARY,
};

for (const [lang, tuple] of Object.entries(COMPACT_CORE_PACK)) {
  const dict: PhraseDict = { ...(FULL_DICTIONARIES[lang] || {}) };
  COMPACT_CORE_KEYS.forEach((key, idx) => {
    if (!dict[key] && tuple[idx]) {
      dict[key] = tuple[idx];
    }
  });
  FULL_DICTIONARIES[lang] = dict;
}

const RUNTIME_CACHE_PREFIX = 'selvix_lang_cache_v1_';
const memoryRuntimeDictionaries = new Map<string, PhraseDict>();

export function getRuntimeTranslationMap(lang: string): PhraseDict {
  if (lang === 'en') return {};
  if (!memoryRuntimeDictionaries.has(lang)) {
    let loaded: PhraseDict = {};
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(`${RUNTIME_CACHE_PREFIX}${lang}`);
        if (raw) {
          loaded = JSON.parse(raw) as PhraseDict;
        }
      } catch {}
    }
    memoryRuntimeDictionaries.set(lang, loaded);
  }
  return memoryRuntimeDictionaries.get(lang)!;
}

export function saveRuntimeTranslations(lang: string, entries: PhraseDict): void {
  if (lang === 'en') return;
  const map = getRuntimeTranslationMap(lang);
  let changed = false;
  for (const [src, dst] of Object.entries(entries)) {
    if (src && dst && map[src] !== dst) {
      map[src] = dst;
      changed = true;
    }
  }
  if (changed && typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(`${RUNTIME_CACHE_PREFIX}${lang}`, JSON.stringify(map));
    } catch {}
  }
}

export function lookupLocalTranslation(sourceText: string, targetLang: string): string | null {
  if (!sourceText || targetLang === 'en') return sourceText;
  const trimmed = sourceText.trim();
  if (!trimmed) return null;

  const staticDict = FULL_DICTIONARIES[targetLang];
  const runtimeDict = getRuntimeTranslationMap(targetLang);

  const exact = staticDict?.[trimmed] ?? runtimeDict[trimmed];
  if (exact !== undefined) return exact;

  // Dynamic patterns (e.g. copyright line, project counts, chats/files, dynamic domain previews)
  const copyrightMatch = trimmed.match(/^(©\s*\d{4}\s+Selvix AI Builder\.)\s+All rights reserved\.$/);
  if (copyrightMatch) {
    const tail = lookupLocalTranslation('All rights reserved.', targetLang);
    if (tail) return `${copyrightMatch[1]} ${tail}`;
  }

  const myProjectsMatch = trimmed.match(/^My projects\s*\((\d+)\)$/);
  if (myProjectsMatch) {
    const prefix = lookupLocalTranslation('My projects', targetLang);
    if (prefix) return `${prefix} (${myProjectsMatch[1]})`;
  }

  if (targetLang === 'sw') {
    const allCountMatch = trimmed.match(/^All\s*\((\d+)\)$/);
    if (allCountMatch) return `Zote (${allCountMatch[1]})`;

    const starredCountMatch = trimmed.match(/^Starred\s*\((\d+)\)$/);
    if (starredCountMatch) return `Zenye nyota (${starredCountMatch[1]})`;

    const historyCountMatch = trimmed.match(/^History\s*\((\d+)\)$/);
    if (historyCountMatch) return `Historia (${historyCountMatch[1]})`;

    const chatsFilesMatch = trimmed.match(/^(\d+)\s+chats\s*·\s*(\d+)\s+files$/);
    if (chatsFilesMatch) {
      return `${chatsFilesMatch[1]} mazungumzo · faili ${chatsFilesMatch[2]}`;
    }

    const filesMatch = trimmed.match(/^(\d+)\s+files$/);
    if (filesMatch) return `faili ${filesMatch[1]}`;

    const msgsMatch = trimmed.match(/^(\d+)\s+msgs$/);
    if (msgsMatch) return `ujumbe ${msgsMatch[1]}`;

    const earnCreditsMatch = trimmed.match(/^Earn\s+(\d+)\s+free credits$/);
    if (earnCreditsMatch) return `Pata salio ${earnCreditsMatch[1]} bure`;

    const publicPreviewMatch = trimmed.match(/^Public projects & (\*\.[^\s]+) preview$/);
    if (publicPreviewMatch) return `Miradi ya umma na hakikisho la ${publicPreviewMatch[1]}`;

    const customSubdomainMatch = trimmed.match(/^Custom (\*\.[^\s]+) subdomains$/);
    if (customSubdomainMatch) return `Vikoa vidogo maalum vya ${customSubdomainMatch[1]}`;

    const instantPreviewMatch = trimmed.match(/^Instant preview on (\*\.[^\s]+)$/);
    if (instantPreviewMatch) return `Hakikisho la papo hapo kwenye ${instantPreviewMatch[1]}`;

    const expandMatch = trimmed.match(/^(Expand|Collapse)\s+(.+)$/);
    if (expandMatch) {
      return `${expandMatch[1] === 'Expand' ? 'Panua' : 'Kunja'} ${expandMatch[2]}`;
    }

    const planBadgeMatch = trimmed.match(/^Plan:\s*(.+)$/);
    if (planBadgeMatch) return `Kifurushi: ${planBadgeMatch[1]}`;

    const bestForMatch = trimmed.match(/^Best for:\s*(.+)$/);
    if (bestForMatch) return `Bora kwa: ${bestForMatch[1]}`;

    const resetSentMatch = trimmed.match(/^Password reset instructions sent to (.+)\.$/);
    if (resetSentMatch) return `Maelekezo ya kuweka nenosiri jipya yametumwa kwa ${resetSentMatch[1]}.`;
  }

  return null;
}
