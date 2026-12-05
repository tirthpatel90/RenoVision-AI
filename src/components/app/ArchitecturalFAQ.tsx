"use client";

// ArchitecturalFAQ — accessible accordion answering homeowner and contractor questions.

import { useState } from "react";
import { ChevronDown, CheckCircle2, ShieldCheck } from "lucide-react";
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
      "Unlike generic diffusion models that generate random houses from text prompts, RenoVision uses a dual-stage workflow: a surface segmentation pass maps your facade geometry (walls, windows, lintels, balconies, and columns). When rendering new materials, unmasked openings like glass and grills stay locked while textures update inside your confirmed polygons.",
    keyTakeaway: "Structure-preserving rendering — your building lines stay consistent.",
  },
  {
    id: "q-2",
    question: "How are the Indian Rupee (INR) cost estimates calculated?",
    answer:
      "Estimates derive from measured surface areas rather than arbitrary guesses. Area is paired with manufacturer coverage rates (such as sq ft per litre for exterior emulsion) plus explicit wastage allowances. Material and labor costs appear separately with low-to-high budget ranges, and every rate is editable.",
    keyTakeaway: "Bill of Quantities with coverage, wastage, and editable line items.",
  },
  {
    id: "q-3",
    question: "Can I adjust boundaries if the AI misses an architectural detail?",
    answer:
      "Yes. Inside the Region Editor you can drag polygon vertices to reshape zones, draw custom regions, split wall sections, or exclude protected features before assigning materials.",
    keyTakeaway: "Vertex-level manual control over every mapped region.",
  },
  {
    id: "q-4",
    question: "Can I bring this report directly to my contractor or painter?",
    answer:
      "Yes. The exported PDF dossier includes side-by-side design views, surface area tables, estimated material quantities (litres, boxes, running feet), and your rate assumptions so contractor bids can be compared apples-to-apples.",
    keyTakeaway: "Printable PDF brief with transparent formulas and quantities.",
  },
];

export function ArchitecturalFAQ() {
  const [openId, setOpenId] = useState<string | null>(FAQS[0].id);

  return (
    <div className="rounded-2xl border border-border bg-card p-6 md:p-10 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-6 border-b border-border/80 gap-3">
        <div>
          <h3 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
            Clear answers on precision, AI &amp; costing
          </h3>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground shrink-0">
          <ShieldCheck className="h-4 w-4 text-emerald-500" aria-hidden />
          <span>Transparent assumptions</span>
        </div>
      </div>

      <div className="divide-y divide-border/70 mt-2">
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
                <span className="text-base sm:text-lg font-medium text-foreground group-hover:text-primary transition-colors">
                  {faq.question}
                </span>
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-full border border-border bg-muted/60 text-muted-foreground transition-transform duration-300 shrink-0 ${
                    isOpen ? "rotate-180 bg-primary/10 text-primary border-primary/30" : ""
                  }`}
                >
                  <ChevronDown className="h-4 w-4" aria-hidden />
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
                    <p className="mt-3 text-sm text-muted-foreground leading-relaxed max-w-3xl">
                      {faq.answer}
                    </p>
                    <div className="mt-3.5 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-primary/5 border border-primary/15 text-xs text-primary font-medium">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" aria-hidden />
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
