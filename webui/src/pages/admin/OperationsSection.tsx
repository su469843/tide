import { Coins, LayoutDashboard } from "lucide-react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { InteractionsSection } from "@/pages/admin/InteractionsSection"
import { EconomySection } from "@/pages/admin/EconomySection"

export function OperationsSection() {
  return (
    <Tabs defaultValue="interactions" className="space-y-5">
      <TabsList className="h-auto w-max min-w-full flex-nowrap justify-start overflow-x-auto rounded-xl bg-secondary/60 p-1">
        <TabsTrigger value="interactions" className="shrink-0 gap-1.5">
          <LayoutDashboard className="size-3.5" /> 互动与签到
        </TabsTrigger>
        <TabsTrigger value="economy" className="shrink-0 gap-1.5">
          <Coins className="size-3.5" /> 虚拟货币
        </TabsTrigger>
      </TabsList>
      <TabsContent value="interactions">
        <InteractionsSection />
      </TabsContent>
      <TabsContent value="economy">
        <EconomySection />
      </TabsContent>
    </Tabs>
  )
}
