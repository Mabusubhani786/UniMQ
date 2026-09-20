import { MqttLayout } from "@/components/layouts/mqtt-layout"

export default function MqttGroupLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return <MqttLayout>{children}</MqttLayout>
}
