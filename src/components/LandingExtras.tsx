"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Building2,
  ChevronDown,
  HelpCircle,
  MapPinPlus,
  MessageCircle,
  QrCode,
  ShieldCheck,
  Store,
  Users,
} from "lucide-react";

const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const ETAAM_WHATSAPP_NUMBER = "967775497454";
export const ETAAM_WHATSAPP_DISPLAY = "775 497 454";

export function buildWhatsAppUrl(message: string): string {
  return `https://wa.me/${ETAAM_WHATSAPP_NUMBER}?text=${encodeURIComponent(
    message
  )}`;
}

const PARTNER_CARDS = [
  {
    icon: Store,
    title: "المطاعم والمخابز",
    desc: "حوّل فائض نهاية اليوم إلى وجبات محفوظة بكرامة بدل الهدر، خلال ثوانٍ وبمتابعة واضحة.",
    tint: "bg-etaam-light text-etaam-primary",
  },
  {
    icon: Building2,
    title: "المساجد والجمعيات",
    desc: "استضف حاوية ذكية (مبردة أو عادية) مع ملصق QR مخصص لتسهيل المشاركة والرقابة داخل الحي.",
    tint: "bg-etaam-cooling-light text-etaam-cooling",
  },
  {
    icon: Users,
    title: "الداعمون والمتطوعون",
    desc: "ساهم في تشغيل أو صيانة الحاويات أو اقتراح مواقع جديدة تخدم الأسر الأكثر احتياجاً.",
    tint: "bg-etaam-amber-light text-etaam-amber",
  },
];

const TRUST_PILLARS = [
  { icon: ShieldCheck, label: "إدارة صلاحية وإخفاء تلقائي" },
  { icon: QrCode, label: "ملصقات QR لكل حاوية" },
  { icon: MessageCircle, label: "نظام بلاغات ودعم مباشر" },
];

export function PartnersSection() {
  return (
    <section
      id="partners"
      className="py-16 sm:py-24 px-4 sm:px-6 bg-etaam-soft/65 border-y border-etaam-border/70 scroll-mt-24"
    >
      <div className="max-w-7xl mx-auto space-y-10">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl space-y-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-etaam-accent-text bg-etaam-light px-3.5 py-1.5 rounded-full">
              <Building2 className="h-3.5 w-3.5" />
              <span>الشركاء والمجتمع</span>
            </span>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-etaam-ink leading-snug">
              ساهم معنا كمطعم، جمعية، أو موقع حاوية
            </h2>
            <p className="text-sm sm:text-base text-etaam-ink-muted leading-relaxed">
              تعتمد منصة إطعام على تكامل الأفراد مع المطاعم والمساجد والجهات
              المجتمعية، مع لوحة رقابة ومتابعة لحظية لضمان الأمان والشفافية.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <a
              href={buildWhatsAppUrl(
                "السلام عليكم، أرغب بالتعاون كشريك في منصة إطعام."
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="etaam-btn-primary text-sm px-5 py-3 rounded-2xl"
            >
              <MessageCircle className="h-4 w-4" />
              <span>تواصل للشراكة</span>
            </a>
            <a
              href={buildWhatsAppUrl(
                "السلام عليكم، أود اقتراح موقع حاوية جديدة في منصة إطعام."
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="etaam-btn-secondary text-sm px-5 py-3 rounded-2xl"
            >
              <MapPinPlus className="h-4 w-4 text-etaam-primary" />
              <span>اقترح موقع حاوية</span>
            </a>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {PARTNER_CARDS.map((item, idx) => {
            const Icon = item.icon;
            return (
              <motion.div
                key={item.title}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-50px" }}
                transition={{
                  duration: 0.5,
                  delay: idx * 0.08,
                  ease: EASE_OUT,
                }}
                className="etaam-card etaam-card-interactive p-6 space-y-4"
              >
                <div
                  className={`h-11 w-11 rounded-2xl ${item.tint} flex items-center justify-center`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <div className="space-y-2">
                  <h3 className="font-display text-lg font-bold text-etaam-ink">
                    {item.title}
                  </h3>
                  <p className="text-sm text-etaam-ink-muted leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              </motion.div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          {TRUST_PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <span
                key={pillar.label}
                className="inline-flex items-center gap-2 rounded-full bg-etaam-surface border border-etaam-border px-4 py-2 text-xs font-semibold text-etaam-ink"
              >
                <Icon className="h-3.5 w-3.5 text-etaam-primary" />
                <span>{pillar.label}</span>
              </span>
            );
          })}
        </div>
      </div>
    </section>
  );
}

const FAQ_ITEMS = [
  {
    q: "كيف تضمن منصة إطعام سلامة وصلاحية الطعام؟",
    a: "كل تصنيف طعام يرتبط بسياسة صلاحية واضحة. يتحقق التطبيق تلقائياً مما إذا كان الطعام يتطلب حاوية مبردة، ويُخفي الإعلان فوراً بمجرد انتهاء المدة المحددة لتقليل أي مخاطر صحية.",
  },
  {
    q: "هل التطبيق مجاني بالكامل وهل يتطلب تسجيل حساب؟",
    a: "نعم، المنصة مجانية 100% ويمكنك تصفح الحاويات والوجبات القريبة واستلامها دون إنشاء حساب أو مشاركة رقم هاتفك، حفاظاً على الكرامة والخصوصية.",
  },
  {
    q: "هل التطبيق متاح لأجهزة Android و iOS؟",
    a: "نسخة الأندرويد (APK) متاحة للتحميل المباشر الآن عبر هذا الموقع ويتم تحديثها تلقائياً مع كل إصدار جديد. نسخة iOS غير منشورة حالياً ومخطط لها لاحقاً.",
  },
  {
    q: "ماذا أفعل إذا وجدت حاوية ممتلئة أو ملاحظة على وجبة؟",
    a: "يوفر التطبيق نظام بلاغات سريع ومحادثة دعم مباشر داخل التطبيق ليصل البلاغ إلى فريق الإشراف فوراً وتُتخذ المعالجة المناسبة.",
  },
  {
    q: "كيف يمكنني اقتراح موقع حاوية جديدة أو المشاركة كشريك؟",
    a: "يمكنك التواصل معنا مباشرة عبر واتساب على الرقم 775497454 لاقتراح موقع حاوية أو التنسيق لمشاركة فائض مطعم أو مخبز أو جمعية.",
  },
];

export function FaqSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section
      id="faq"
      className="px-4 sm:px-6 pb-16 sm:pb-24 scroll-mt-24"
    >
      <div className="max-w-4xl mx-auto space-y-8">
        <div className="text-center space-y-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-etaam-accent-text bg-etaam-light px-3.5 py-1.5 rounded-full">
            <HelpCircle className="h-3.5 w-3.5" />
            <span>الأسئلة الشائعة</span>
          </span>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-etaam-ink">
            إجابات واضحة عن كل ما يهمك
          </h2>
        </div>

        <div className="space-y-3">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div
                key={item.q}
                className="etaam-card overflow-hidden transition-colors"
              >
                <button
                  type="button"
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="w-full flex items-center justify-between gap-4 text-right px-5 py-4 hover:bg-etaam-soft/60 transition-colors"
                >
                  <span className="text-sm sm:text-base font-bold text-etaam-ink">
                    {item.q}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 text-etaam-ink-muted shrink-0 transition-transform duration-200 ${
                      isOpen ? "rotate-180 text-etaam-primary" : ""
                    }`}
                  />
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.24, ease: EASE_OUT }}
                      className="overflow-hidden"
                    >
                      <p className="px-5 pb-5 text-sm text-etaam-ink-muted leading-relaxed">
                        {item.a}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
