import React, { useEffect, useRef, useState } from "react";
import { X, Send, Mail, User, MessageSquare } from "lucide-react";
import toast from "react-hot-toast";
import emailjs from "@emailjs/browser";

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

const ContactFormModal = ({ isOpen, onClose }) => {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    message: "",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const dialogRef = useRef(null);
  const nameInputRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;

    const opener = document.activeElement;
    nameInputRef.current?.focus();

    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) {
        opener.focus();
      }
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        if (event.defaultPrevented || isSubmitting) return;
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key !== "Tab" || !dialogRef.current) return;

      const focusable = dialogRef.current.querySelectorAll(FOCUSABLE_SELECTOR);
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      const insideDialog = dialogRef.current.contains(active);

      if (event.shiftKey && (active === first || !insideDialog)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !insideDialog)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const serviceId =
        import.meta.env.VITE_EMAILJS_SERVICE_ID || "YOUR_SERVICE_ID";
      const templateId =
        import.meta.env.VITE_EMAILJS_TEMPLATE_ID || "YOUR_TEMPLATE_ID";
      const publicKey =
        import.meta.env.VITE_EMAILJS_PUBLIC_KEY || "YOUR_PUBLIC_KEY";

      await emailjs.send(
        serviceId,
        templateId,
        {
          from_name: formData.name,
          reply_to: formData.email,
          message: formData.message,
          to_email:
            import.meta.env.VITE_EMAILJS_RECEIVER_EMAIL ||
            "annifind010@gmail.com",
        },
        publicKey
      );

      toast.success("Message sent successfully!");

      setFormData({
        name: "",
        email: "",
        message: "",
      });

      setTimeout(() => {
        onClose();
      }, 1000);
    } catch (error) {
      console.error("EmailJS Error:", error);
      toast.error("Failed to send message. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="contact-support-title"
      ref={dialogRef}
    >
      <div className="relative w-full max-w-md bg-surface border border-line rounded-[10px] shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close contact dialog"
          className="absolute top-4 right-4 p-1.5 text-subtle hover:text-ink transition-colors rounded-[10px] hover:bg-wash"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="p-6 border-b border-hairline">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-9 h-9 bg-tint border border-line rounded-[10px] flex items-center justify-center">
              <Mail className="w-4 h-4 text-action" />
            </div>
            <h2
              id="contact-support-title"
              className="text-lg font-semibold text-ink"
            >
              Contact Support
            </h2>
          </div>
          <p className="text-xs text-subtle">
            Questions, billing requests, or repository feedback — we reply as quickly as possible.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label
              htmlFor="contact-name"
              className="block text-xs font-semibold text-subtle uppercase tracking-wider mb-1.5"
            >
              Your Name
            </label>
            <div className="relative">
              <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
              <input
                type="text"
                id="contact-name"
                name="name"
                ref={nameInputRef}
                value={formData.name}
                onChange={handleChange}
                required
                placeholder="Alex Rivera"
                className="w-full bg-well border border-line rounded-[10px] py-2.5 pl-10 pr-4 text-xs text-ink placeholder-muted focus:outline-none focus:border-action transition-colors"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="contact-email"
              className="block text-xs font-semibold text-subtle uppercase tracking-wider mb-1.5"
            >
              Email Address
            </label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
              <input
                type="email"
                id="contact-email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                required
                placeholder="alex@example.com"
                className="w-full bg-well border border-line rounded-[10px] py-2.5 pl-10 pr-4 text-xs text-ink placeholder-muted focus:outline-none focus:border-action transition-colors"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="contact-message"
              className="block text-xs font-semibold text-subtle uppercase tracking-wider mb-1.5"
            >
              Message
            </label>
            <div className="relative">
              <MessageSquare className="absolute left-3 top-3 w-4 h-4 text-muted" />
              <textarea
                id="contact-message"
                name="message"
                value={formData.message}
                onChange={handleChange}
                required
                rows="5"
                placeholder="Describe your question or issue..."
                className="w-full bg-well border border-line rounded-[10px] py-2.5 pl-10 pr-4 text-xs text-ink placeholder-muted focus:outline-none focus:border-action transition-colors resize-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full px-5 py-2.5 bg-action hover:bg-action-hover text-on-action rounded-[10px] text-xs font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {isSubmitting ? (
              <>
                <div className="w-4 h-4 border-2 border-paper/30 border-t-paper rounded-full animate-spin" />
                Sending...
              </>
            ) : (
              <>
                <Send className="w-3.5 h-3.5" />
                Send Message
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};

export default ContactFormModal;
