import { useState } from 'react';
import { useLandingCms } from '../data/CmsContext';
import './FAQ.css';

export function FAQ() {
  const { faqs, landing } = useLandingCms();
  const [open, setOpen] = useState<number | null>(0);
  const items = faqs.length
    ? faqs
    : [
        {
          id: 'empty',
          question: 'Chưa có câu hỏi',
          answer: 'Quản trị viên chưa công bố FAQ.',
          sortOrder: 0,
          isActive: true,
        },
      ];

  return (
    <section className="section faq" id="faq">
      <div className="container">
        <p className="section-kicker">{landing?.faqTeaserTitle || 'Câu hỏi thường gặp'}</p>
        <h2 className="section-title">
          {landing?.faqTeaserBody || 'Giải đáp nhanh trước khi đặt'}
        </h2>

        <div className="faq__list">
          {items.map((item, index) => {
            const isOpen = open === index;
            return (
              <div key={item.id || item.question} className={`faq__item ${isOpen ? 'faq__item--open' : ''}`}>
                <button
                  type="button"
                  className="faq__q"
                  aria-expanded={isOpen}
                  onClick={() => setOpen(isOpen ? null : index)}
                >
                  <span>{item.question}</span>
                  <em aria-hidden>{isOpen ? '−' : '+'}</em>
                </button>
                {isOpen ? <p className="faq__a">{item.answer}</p> : null}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
