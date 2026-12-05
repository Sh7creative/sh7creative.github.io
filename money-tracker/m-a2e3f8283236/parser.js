/* Bank SMS parser: English + Arabic, any bank. Works in the browser and in Node. */
(function (root) {
  'use strict';

  var AR = '٠١٢٣٤٥٦٧٨٩', FA = '۰۱۲۳۴۵۶۷۸۹';
  function normDigits(s) {
    return String(s)
      .replace(/[٠-٩]/g, function (d) { return AR.indexOf(d); })
      .replace(/[۰-۹]/g, function (d) { return FA.indexOf(d); })
      .replace(/٫/g, '.').replace(/٬/g, ',')
      .replace(/[‎‏‪-‮]/g, '');
  }

  // token -> ISO code ('' = use the user's main currency)
  var CUR_TOKENS = {
    'SAR': 'SAR', 'SR': 'SAR', 'ر.س': 'SAR', 'ر س': 'SAR', 'ريال سعودي': 'SAR', 'ريال': '',
    'AED': 'AED', 'DHS': 'AED', 'د.إ': 'AED', 'د.ا': 'AED', 'درهم': 'AED',
    'KWD': 'KWD', 'KD': 'KWD', 'د.ك': 'KWD', 'دينار كويتي': 'KWD',
    'QAR': 'QAR', 'QR': 'QAR', 'ر.ق': 'QAR', 'ريال قطري': 'QAR',
    'BHD': 'BHD', 'BD': 'BHD', 'د.ب': 'BHD', 'دينار بحريني': 'BHD',
    'OMR': 'OMR', 'RO': 'OMR', 'R.O.': 'OMR', 'R.O': 'OMR', 'ر.ع.': 'OMR', 'ر.ع': 'OMR', 'ريال عماني': 'OMR', 'ريال عُماني': 'OMR',
    'EGP': 'EGP', 'ج.م': 'EGP', 'جنيه': 'EGP',
    'JOD': 'JOD', 'JD': 'JOD', 'دينار أردني': 'JOD', 'دينار اردني': 'JOD', 'دينار': '',
    'USD': 'USD', 'US$': 'USD', '$': 'USD', 'دولار': 'USD',
    'EUR': 'EUR', '€': 'EUR', 'يورو': 'EUR',
    'GBP': 'GBP', '£': 'GBP', 'INR': 'INR', '₹': 'INR', 'PKR': 'PKR', 'TRY': 'TRY'
  };
  var CUR_LOOKUP = {};
  Object.keys(CUR_TOKENS).forEach(function (k) { CUR_LOOKUP[k.toUpperCase()] = CUR_TOKENS[k]; });
  function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  var curAlt = Object.keys(CUR_TOKENS).sort(function (a, b) { return b.length - a.length; }).map(function (t) {
    return /^[A-Za-z]+$/.test(t) ? '(?<![A-Za-z])' + t + '(?![A-Za-z])' : esc(t);
  }).join('|');
  var NUM = '\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?';
  var AMOUNT_RE = new RegExp('(' + curAlt + ')\\s*[:\\-]?\\s*(' + NUM + ')|(' + NUM + ')\\s*(' + curAlt + ')', 'gi');
  var BARE_AMOUNT_RE = new RegExp('(?:amount|amt|مبلغ|بمبلغ|المبلغ|بقيمة|قيمة)\\s*[::\\-]?\\s*(' + NUM + ')', 'i');

  var RE_OTP = /\b(otp|one[- ]time|verification code|passcode|activation code|do not share|don't share)\b|رمز التحقق|رمز التفعيل|كلمة المرور|الرمز السري|كلمة السر|لا تشارك/i;
  var RE_FAILED = /\b(declined|insufficient|failed|unsuccessful|rejected|not completed)\b|مرفوض|رفض|غير كاف|لم تتم|لم يتم|فشل/i;
  var RE_PROMO = /\b(offer|win|promo|coupon|voucher|cashback up to|apply now)\b|%|عرض|عروض|احصل|اربح|كود|قسيمة|استخدم الرمز/i;
  var RE_ACCT = /بطاقة|حساب|\bcard\b|\baccount\b|a\/c|acct|[*xX]{1,}\d{3,4}|\d{3,4}\*/i;
  var RE_BAL = /balance|\bbal\b|avail|remaining|limit|رصيد|المتاح|المتبقي|الحد/i;
  var RE_FEE = /\bfees?\b|\bvat\b|\btax\b|رسوم|ضريبة|عمولة/i;

  var CREDIT_RES = [/\bcredited\b|\bdeposit(?:ed)?\b|\breceived\b|\bsalary\b|\bpayroll\b|\brefund(?:ed)?\b|\breversal\b|\breversed\b|\bincoming\b|\binward\b|\bcredit\b|\bcashback\b/i,
    /إيداع|ايداع|دائن|راتب|رواتب|وارد|استرداد|استرجاع|مسترد|إضافة|اضافة|أضيف|عكس عملية/];
  var DEBIT_RES = [/\bpurchase\b|\bdebited\b|\bdebit\b|\bspent\b|\bwithdraw(?:n|al)?\b|\bpaid\b|\bpayment\b|\bpos\b|\boutgoing\b|\boutward\b|\bdeducted\b|\bcharged\b|\butili[sz]ed\b|\bused\b|\btransfer(?:red)? to\b|\bsent\b|\batm\b|\binstal?lment\b/i,
    /شراء|مشتريات|خصم|سحب|مدين|دفع|سداد|صادر|مدفوعات|نقاط بيع|نقاط البيع|تحويل الى|تحويل إلى|قسط|استقطاع/];

  function firstIndex(text, res) {
    var best = -1;
    res.forEach(function (re) {
      var m = re.exec(text);
      if (m && (best < 0 || m.index < best)) best = m.index;
    });
    return best;
  }

  var BANKS = [
    ['Al Rajhi', /rajhi|الراجحي/i], ['SNB', /\bsnb\b|alahli|\bncb\b|الأهلي السعودي|الاهلي السعودي/i],
    ['Riyad Bank', /riyad ?bank|بنك الرياض/i], ['Alinma', /alinma|الإنماء|الانماء/i],
    ['SAB', /\bsabb?\b/i], ['BSF', /\bbsf\b|fransi|الفرنسي/i], ['ANB', /\banb\b|العربي الوطني/i],
    ['Albilad', /albilad|بنك البلاد/i], ['AlJazira', /jazira|بنك الجزيرة/i],
    ['STC Pay', /stc ?pay/i], ['urpay', /urpay/i], ['Emirates NBD', /emirates ?nbd|\benbd\b/i],
    ['ADCB', /\badcb\b/i], ['FAB', /\bfab\b/i], ['Mashreq', /mashreq/i], ['DIB', /\bdib\b/i],
    ['NBK', /\bnbk\b/i], ['KFH', /\bkfh\b|بيتك/i], ['QNB', /\bqnb\b/i], ['CIB', /\bcib\b/i],
    ['NBE', /\bnbe\b/i], ['Banque Misr', /banque ?misr|بنك مصر/i], ['HSBC', /hsbc/i],
    ['Bank Muscat', /bank ?muscat|بنك مسقط/i], ['NBO', /\bnbo\b|national bank of oman|البنك الوطني العماني/i], ['Bank Dhofar', /dhofar|بنك ظفار/i],
    ['Sohar International', /sohar ?(?:int|bank)|صحار الدولي/i], ['Oman Arab Bank', /oman arab|\boab\b|بنك عمان العربي/i], ['Bank Nizwa', /nizwa|بنك نزوى/i],
    ['Ahli Bank', /ahli ?bank|البنك الأهلي/i], ['Alizz Islamic', /alizz|العز الإسلامي/i],
    ['Arab Bank', /arab ?bank|البنك العربي/i]
  ];
  function detectBank(sender, text) {
    var hay = (sender || '') + ' ' + text;
    for (var i = 0; i < BANKS.length; i++) if (BANKS[i][1].test(hay)) return BANKS[i][0];
    if (sender && !/^[+\d\s]+$/.test(sender)) return sender.trim().slice(0, 20);
    return 'Bank';
  }

  // Category rules, checked in order against merchant first, then whole message.
  var CAT_RULES = [
    ['installments', /\bloan\b|instal?lment|\bemi\b|mortgage|finance payment|tamara|tabby|قسط|أقساط|اقساط|تمويل|قرض|تمارا|تابي/i],
    ['investment', /invest|brokerage|tadawul|mutual fund|securities|\bcapital\b|استثمار|تداول|صندوق|محفظة استثمارية|الراجحي المالية|دراية/i],
    ['cash', /\batm\b|cash withdrawal|cash wdl|سحب نقدي|صراف/i],
    ['groceries', /panda|othaim|carrefour|lulu|danube|tamimi|farm superstores|bindawood|nesto|spinneys|al meera|km trading|sultan center|al fair|supermarket|hypermarket|grocery|\bmarket\b|bakery|بنده|بندة|العثيم|كارفور|لولو|الدانوب|التميمي|بن داود|سوبرماركت|هايبر|بقالة|تموينات|مخبز|مخابز/i],
    ['dining', /restaurant|cafe|coffee|starbucks|mcdonald|\bkfc\b|burger|pizza|albaik|al baik|herfy|kudu|shawarma|hungerstation|jahez|talabat|mrsool|dunkin|barn'?s|bakehouse|مطعم|مطاعم|كافيه|قهوة|كوفي|البيك|هرفي|كودو|شاورما|هنقرستيشن|جاهز|طلبات|مرسول|برجر|بيتزا/i],
    ['transport', /uber|careem|bolt|taxi|fuel|petrol|gas station|aldrees|sasco|oman oil|al ?maha|\bshell\b|otaxi|mwasalat|\bnaft\b|adnoc|enoc|parking|salik|metro|airline|saudia|flynas|flyadeal|محطة|بنزين|وقود|أوبر|اوبر|كريم|الدريس|ساسكو|مواقف|طيران|تذكرة/i],
    ['bills', /\bstc\b|mobily|zain|etisalat|\bdu\b|ooredoo|vodafone|omantel|awasr|\bnama\b|mazoon|majan|diam|oifc|عمانتل|أوريدو|اوريدو|electric|water|internet|telecom|sadad|\bbill\b|utility|\bsec\b|dewa|الكهرباء|المياه|سداد|فاتورة|فواتير|موبايلي|زين|اتصالات|الاتصالات/i],
    ['health', /pharmacy|nahdi|dawaa|hospital|clinic|medical|dental|\blab\b|صيدلية|النهدي|الدواء|مستشفى|عيادة|عيادات|مجمع طبي|طبي|مختبر/i],
    ['entertainment', /netflix|spotify|cinema|\bvox\b|\bamc\b|muvi|playstation|\bsteam\b|xbox|shahid|youtube|disney|anghami|game|سينما|شاهد|ترفيه|ألعاب|العاب/i],
    ['education', /school|university|college|tuition|course|academy|udemy|coursera|مدرسة|مدارس|جامعة|رسوم دراسية|معهد|أكاديمية|اكاديمية/i],
    ['shopping', /amazon|noon|jarir|extra|ikea|shein|namshi|zara|h&m|centrepoint|max fashion|\bmall\b|store|aliexpress|temu|نون|جرير|اكسترا|ايكيا|شي ان|نمشي|سنتربوينت|متجر|مول/i],
    ['transfers', /transfer|remittance|\bsent\b|حوالة|حواله|تحويل/i]
  ];
  function categorize(type, merchant, body) {
    var m = (merchant || '').toLowerCase(), b = (body || '').toLowerCase();
    if (type === 'credit') {
      if (/salary|payroll|راتب|رواتب/i.test(b)) return 'salary';
      if (/refund|reversal|reversed|cashback|استرداد|استرجاع|مسترد|عكس عملية/i.test(b)) return 'refund';
      return 'income_other';
    }
    var i;
    if (m) for (i = 0; i < CAT_RULES.length; i++) if (CAT_RULES[i][1].test(m)) return CAT_RULES[i][0];
    for (i = 0; i < CAT_RULES.length; i++) if (CAT_RULES[i][1].test(b)) return CAT_RULES[i][0];
    return 'other';
  }

  function cleanMerchant(s) {
    s = s.replace(/\s+(?:on|dated?|at|using|via|card|ref\w*|bal(?:ance)?|avail\w*|في|بتاريخ|يوم|الرصيد|رصيد|المبلغ|مبلغ)(?=[\s:.,]|$)[\s\S]*$/i, '');
    s = s.replace(/\.\s[\s\S]*$/, '').replace(/\s+\d{1,4}[-\/]\d{1,2}[-\/]\d{1,4}[\s\S]*$/, '');
    s = s.replace(/\s+/g, ' ').replace(/^[\s:.\-–,]+|[\s:.\-–,؛;]+$/g, '').slice(0, 40).trim();
    if (!s || /^[\d*#xX\s:.\-\/]+$/.test(s)) return '';
    if (/^(حساب|الحساب|حسابك|حسابكم|بطاقة|بطاقتك|البطاقة|account|a\/c|acct|ac\b|your|card|you\b)/i.test(s)) return '';
    return s;
  }
  function findMerchant(text, type) {
    var pats = [
      /(?:merchant|biller|description|narration|details|التاجر|المتجر|الجهة|المفوتر|الوصف|البيان)\s*[::\-]?\s*(?:\d+\s*-\s*)?([^\n]+)/gi,
      /(?:^|[\s,.])(?:لدى|لدي|عند)\s*[::\-]?\s*([^\n]+)/g,
      /(?:\bat\b|@)\s*[::\-]?\s*([^\n]+)/gi
    ];
    if (type === 'debit') pats.push(/(?:^|[\s,.])(?:إلى|الى|للمستفيد|المستفيد|المستلم|لصالح)\s*[::\-]?\s*([^\n]+)/g, /\bto\b\s*[::\-]?\s*([^\n]+)/gi);
    else pats.push(/(?:^|[\s,.])من\s*[::\-]?\s*([^\n]+)/g, /\bfrom\b\s*[::\-]?\s*([^\n]+)/gi);
    for (var i = 0; i < pats.length; i++) {
      var m; pats[i].lastIndex = 0;
      while ((m = pats[i].exec(text))) { var c = cleanMerchant(m[1]); if (c) return c; }
    }
    return '';
  }

  var MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function mkDate(y, m, d) {
    y = +y; m = +m; d = +d;
    if (y < 100) y += 2000;
    if (m > 12 && d <= 12) { var t = m; m = d; d = t; }
    if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return '';
    return y + '-' + pad(m) + '-' + pad(d);
  }
  function findDate(text) {
    var m = /(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/.exec(text);
    if (m) { var r = mkDate(m[1], m[2], m[3]); if (r) return r; }
    m = /(?<!\d)(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4}|\d{2})(?!\d)/.exec(text);
    if (m) { r = mkDate(m[3], m[2], m[1]); if (r) return r; }
    m = /(?<!\d)(\d{1,2})[-\s]?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[-\s,]*(\d{4}|\d{2})(?!\d)/i.exec(text);
    if (m) { r = mkDate(m[3], MONTHS[m[2].toLowerCase()], m[1]); if (r) return r; }
    return '';
  }

  function hash(s) {
    var h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  }

  function today() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }

  /** parse one SMS. opts: {sender, date (YYYY-MM-DD fallback), currency (main)} */
  function parseMessage(raw, opts) {
    opts = opts || {};
    var text = normDigits(raw || '').replace(/\r/g, '').trim();
    if (text.length < 8) return { ok: false, reason: 'too short' };
    if (RE_OTP.test(text)) return { ok: false, reason: 'verification code' };
    if (RE_FAILED.test(text)) return { ok: false, reason: 'declined or failed' };
    if (RE_PROMO.test(text) && !RE_ACCT.test(text)) return { ok: false, reason: 'advert' };

    // amounts
    var amount = null, cur = '', balance = null, prevEnd = 0, m;
    AMOUNT_RE.lastIndex = 0;
    while ((m = AMOUNT_RE.exec(text))) {
      var val = parseFloat((m[2] || m[3]).replace(/,/g, ''));
      var code = CUR_LOOKUP[(m[1] || m[4]).toUpperCase()];
      var before = text.slice(Math.max(prevEnd, m.index - 30), m.index);
      prevEnd = m.index + m[0].length;
      if (RE_BAL.test(before)) { if (balance === null) balance = val; continue; }
      if (RE_FEE.test(before)) continue;
      if (amount === null && val > 0) { amount = val; cur = code || opts.currency || ''; }
    }
    if (amount === null) {
      m = BARE_AMOUNT_RE.exec(text);
      if (m) { amount = parseFloat(m[1].replace(/,/g, '')); cur = opts.currency || ''; }
    }
    if (amount === null || !(amount > 0)) return { ok: false, reason: 'no amount' };

    // direction
    var t = text.replace(/credit card|debit card|بطاقة ائتمانية|البطاقة الائتمانية|بطاقة الائتمان|بطاقة مدى/gi, ' card ');
    var ci = firstIndex(t, CREDIT_RES), di = firstIndex(t, DEBIT_RES);
    var type;
    if (ci < 0 && di < 0) return { ok: false, reason: 'not a transaction' };
    if (ci < 0) type = 'debit'; else if (di < 0) type = 'credit'; else type = ci < di ? 'credit' : 'debit';

    var merchant = findMerchant(text, type);
    var date = findDate(text) || opts.date || today();
    var cardM = /(?:[*xX]+|ending(?: in)?\s+)(\d{3,4})(?!\d)|(?<!\d)(\d{3,4})\*+/.exec(text);
    var tx = {
      date: date, type: type, amount: Math.round(amount * 1000) / 1000, cur: cur,
      merchant: merchant, cat: categorize(type, merchant, text),
      bank: detectBank(opts.sender, text), card: cardM ? (cardM[1] || cardM[2]) : '',
      balance: balance, body: text.slice(0, 400)
    };
    tx.id = hash([tx.date, tx.type, tx.amount, tx.cur, text.replace(/\s+/g, ' ')].join('|'));
    return { ok: true, tx: tx };
  }

  /** split pasted text into individual messages */
  function splitMessages(text) {
    text = String(text || '').replace(/\r/g, '').trim();
    if (!text) return [];
    var blocks = text.split(/\n\s*\n+/).map(function (s) { return s.trim(); }).filter(Boolean);
    if (blocks.length > 1) return blocks;
    var lines = text.split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
    if (lines.length > 1) {
      var good = lines.filter(function (l) { return parseMessage(l).ok; }).length;
      if (good >= 2) return lines;
    }
    return [text];
  }

  var api = { parseMessage: parseMessage, splitMessages: splitMessages, categorize: categorize, normDigits: normDigits, today: today };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SmsParser = api;
})(typeof window !== 'undefined' ? window : this);
