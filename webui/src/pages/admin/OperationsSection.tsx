import { Coins, LayoutDashboard } from "lucide-react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { InteractionsSection } from "@/pages/admin/InteractionsSection"
import { EconomySection } from "@/pages/admin/EconomySection"

export function OperationsSection() {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold tracking-tight">社区运营</h2>
        <p className="mt-1 text-[13px] text-muted-foreground">签到、互动任务与虚拟货币的统一入口，改动即时生效。</p>
      </div>
      <Tabs defaultValue="interactions" className="space-y-5">
        <TabsList className="grid h-auto w-full grid-cols-2 gap-1 rounded-xl bg-secondary/60 p-1">
          <TabsTrigger value="interactions" className="w-full gap-1.5 py-2">
            <LayoutDashboard className="size-4" /> 互动与签到
          </TabsTrigger>
          <TabsTrigger value="economy" className="w-full gap-1.5 py-2">
            <Coins className="size-4" /> 虚拟货币
          </TabsTrigger>
        </TabsList>
        <TabsContent value="interactions">
          <InteractionsSection />
        </TabsContent>
        <TabsContent value="economy">
          <EconomySection />
        </TabsContent>
      </Tabs>
    </div>
  )
}
