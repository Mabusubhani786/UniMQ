import Link from "next/link";
import { Button } from "@/components/ui/button";

const features = [
  {
    title: "Hybrid Booking",
    description:
      "Book online video consultations or offline clinic visits — the system recommends the right mode for your condition.",
  },
  {
    title: "Mode Safety Lock",
    description:
      "Clinically validated red-flag rules block unsafe online bookings and guide you to urgent or in-person care.",
  },
  {
    title: "Transparent Pricing",
    description:
      "Doctor Fee, Slot Fee, Mode Fee, and taxes shown separately — Total Payable before you pay. No hidden charges.",
  },
  {
    title: "Doctor-Controlled Calendar",
    description:
      "Doctors set their own slot durations, breaks, and mode-based fees for sustainable schedules.",
  },
  {
    title: "Unified Medical History",
    description:
      "Every consultation — online or offline — recorded in one continuous history with clear visit markers.",
  },
  {
    title: "Family Health Vault",
    description:
      "Manage dependents' records with visit-based sharing that expires automatically after each consultation.",
  },
];

export default function HomePage() {
  return (
    <div className="flex flex-col gap-8">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">
          Safe Hybrid Doctor Appointments
        </h1>
        <p className="max-w-2xl text-muted-foreground">
          UniMQ connects patients and doctors for online and offline
          consultations — with clinical safety locks, transparent INR pricing,
          doctor-controlled schedules, and continuous family health records.
        </p>
      </div>
      <div className="flex gap-4">
        <Button nativeButton={false} render={<Link href="/about" />}>
          Learn More
        </Button>
        <Button
          variant="outline"
          nativeButton={false}
          render={<Link href="/contact" />}
        >
          Get in Touch
        </Button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {features.map((f) => (
          <div key={f.title} className="rounded-lg border p-4">
            <h2 className="font-semibold">{f.title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {f.description}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
