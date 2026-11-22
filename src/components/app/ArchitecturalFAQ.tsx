"use client";

// Interactive Architectural FAQ Accordion
// Answers homeowner and contractor questions with transparent architectural detail.

import { useState } from "react";
import { ChevronDown, CheckCircle2, ShieldCheck, HelpCircle } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

interface FAQItem {
  id: string;
  question: string;
  answer: string;
  keyTakeaway: string;
}

const FAQS: FAQItem[] = [
  {
    id: "q-1",
    question: "How does the AI preserve my home's actual structure without hallucinating?",
    answer:
      "Unlike generic diffusion models that generate random houses from text prompts, RenoVision uses a dual-engine architecture: an initial sub-pixel polygon segmentation pass maps your exact facade geometry (eaves, window openings, lintels, and columns). When rendering new materials, the original image's unmasked regions (windows, grills, structural beams) remain 100% frozen, applying texture and lighting recalculations strictly inside your confirmed polygons.",
    keyTakeaway: "Zero hallucination guarantee — your real building lines remain untouched.",
  },
  {
    id: "q-2",
    question: "How are the Indian Rupee (INR) cost estimates calculated?",
    answer:
      "Estimates are derived from physical geometry rather than arbitrary AI guesses. Your surface area is multiplied by standard manufacturer coverage rates (e.g. 75 sq ft per litre for 2 coats of weatherproof emulsion) plus an 8% to 15% wastage allowance. Regional labor rates and material rates are calculated separately, with every single unit cost fully editable in your final report.",
    keyTakeaway: "True Bill of Quantities (BoQ) with coverage, wastage, and editable line items.",
  },
  {
    id: "q-3",
    question: "Can I adjust boundaries if the AI misses an architectural detail?",
    answer:
      "Yes. The Region Editor lets you grab any polygon vertex, drag to adjust boundaries, add new custom regions, split complex wall segments, or mark specific elements (like stained glass or heritage stone) as protected untouched zones.",
    keyTakeaway: "Full manual control with vertex-level precision editing.",
  },
  {
    id: "q-4",
    question: "Can I bring this report directly to my contractor or painter?",
    answer:
      "Absolutely. The exported PDF report includes side-by-side design comparisons, surface area schedules, calculated material quantities (litres of paint, boxes of tiles, running feet of railing), and the underlying mathematical assumptions. Contractors use it as an objective bidding reference to prevent over-quoting.",
    keyTakeaway: "Professional contractor-ready PDF specification with transparent math.",
  },
];

export function ArchitecturalFAQ() {
  const [openId, setOpenId] = useState<string | null>(FAQS[0].id);

  return (
    <div className="rounded-3xl border border-border/80 bg-card p-6 md:p-10 shadow-lg">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-6 border-b border-border/80 gap-3">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-mono font-semibold text-primary uppercase tracking-wider">
            <HelpCircle className="h-4 w-4" />
            <span>Frequently Asked Questions</span>
          </div>
          <h3 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight mt-1">
            Clear answers on precision, AI & costing
          </h3>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-mono">
          <ShieldCheck className="h-4 w-4 text-emerald-500" />
          <span>Honest & transparent architecture</span>
        </div>
      </div>

      <div className="divide-y divide-border/60 mt-4">
        {FAQS.map((faq) => {
          const isOpen = openId === faq.id;
          return (
            <div key={faq.id} className="py-5">
              <button
                type="button"
                onClick={() => setOpenId(isOpen ? null : faq.id)}
                className="w-full flex items-center justify-between text-left gap-4 group"
                aria-expanded={isOpen}
              >
                <span className="text-base sm:text-lg font-semibold text-foreground group-hover:text-primary transition-colors">
                  {faq.question}
                </span>
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-full border border-border/80 bg-muted/50 text-muted-foreground transition-transform duration-300 shrink-0 ${
                    isOpen ? "rotate-180 bg-primary/10 text-primary border-primary/30" : ""
                  }`}
                >
                  <ChevronDown className="h-4 w-4" />
                </span>
              </button>

              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.25, ease: "easeInOut" }}
                    className="overflow-hidden"
                  >
                    <p className="mt-3 text-sm text-muted-foreground leading-relaxed">
                      {faq.answer}
                    </p>
                    <div className="mt-3.5 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-primary/5 border border-primary/15 text-xs font-mono text-primary font-medium">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                      <span>{faq.keyTakeaway}</span>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    </div>
  );
}

