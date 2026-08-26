export default function AboutPage() {
  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">About UniMQ</h1>
        <p className="text-muted-foreground">
          The safest, most doctor-friendly hybrid appointment platform for India
          — every consultation in the right mode, on a sustainable schedule,
          with one continuous health record.
        </p>
      </div>

      <div className="space-y-2">
        <h2 className="text-xl font-semibold">The Problem</h2>
        <p>
          Current platforms treat online and offline consultations loosely —
          patients can book video visits even when a physical examination is
          clinically necessary. Doctors have little control over slot duration,
          breaks, and fees. Cancellation flows are one-sided, medical history is
          scattered across visits, and family health management is weak.
        </p>
      </div>

      <div className="space-y-2">
        <h2 className="text-xl font-semibold">Our Approach</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            Clinical mode-safety locks: red-flag answers block unsafe online
            bookings; doctors can override only with a written clinical reason,
            permanently logged.
          </li>
          <li>
            Doctor schedule autonomy: slots, breaks, and fees per mode are set
            by the doctor — never the platform.
          </li>
          <li>
            Fair booking lifecycle: mandatory cancellation reasons, one-time
            reschedules with patient approval, and no-show grace periods.
          </li>
          <li>
            Transparent pricing: Doctor Fee, Slot Fee, Mode Fee, and taxes
            displayed separately before payment.
          </li>
          <li>
            Continuity of care: unified medical history, AI-drafted summaries
            approved by your doctor, and visit-based family sharing that expires
            automatically.
          </li>
          <li>
            AI assists with guidance only — it never diagnoses or prescribes.
          </li>
        </ul>
      </div>

      <div className="space-y-2">
        <h2 className="text-xl font-semibold">MVP Scope</h2>
        <p>
          India-first launch, payments in INR via Razorpay (UPI, cards,
          netbanking), English UI on IST timezone, responsive web for patients,
          doctors, caregivers, and admins.
        </p>
      </div>
    </div>
  );
}
