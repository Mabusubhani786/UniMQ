export default function ContactPage() {
  return (
    <div className="flex flex-col gap-6">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">Contact</h1>
        <p className="text-muted-foreground">
          Questions about bookings, doctor onboarding, or your records?
          We&apos;d love to hear from you.
        </p>
      </div>
      <div className="space-y-1">
        <p>
          Support: <strong>support@UniMQ.in</strong>
        </p>
        <p>
          Doctor onboarding: <strong>doctors@UniMQ.in</strong>
        </p>
      </div>
      <p className="text-sm text-muted-foreground">
        For medical emergencies, contact your local emergency services — the
        platform does not provide emergency care.
      </p>
    </div>
  );
}
