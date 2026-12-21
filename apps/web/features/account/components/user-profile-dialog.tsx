"use client"

import { type ReactNode } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { cn } from "cn"
import { flushSync } from "react-dom"
import { useForm } from "react-hook-form"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs"
import {
  TooltipProvider,
} from "@/components/ui/tooltip"
import { useIsMobile } from "@/hooks/use-mobile"

import { useTheme } from "next-themes"
import { toast } from "sonner"

import { LANDING_STORAGE_KEY, PROFILE_DIALOG_SURFACE, PROFILE_DIALOG_TABS, type ProfileDialogTab } from "./data"
import { accountSettingsSchema, type AccountSettingsValues } from "./form-schemas"
import {
  PreferencesTabContent,
} from "./user-profile-dialog-preferences-tab"
import { ProfileTabContent } from "./user-profile-dialog-profile-tab"
import {
  DIALOG_INSET_SEPARATOR_CLASS,
  FIELD_LABEL_LINE,
  firstRefused,
  FORM_ID,
  preferenceDefaults,
} from "./user-profile-dialog-shared"

// ReUI Dialog 10 (Account Settings Modal), opened from the account menu: each
// menu item opens it on its own tab. The block renders its own launch button
// and starts open; here the menu is the trigger, so open and the active tab
// are the caller's. Everything inside the dialog is the block's, as installed,
// with its fields held by one validated form.
export function UserProfileDialog({
  open,
  onOpenChange,
  activeTab,
  onActiveTabChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  activeTab: ProfileDialogTab
  onActiveTabChange: (tab: ProfileDialogTab) => void
}) {
  // lg (1024) keeps the tab rail inline + full-width through mobile and tablet,
  // and matches the lg: layout switch below so it never squeezes into the sidebar.
  const isMobile = useIsMobile(1024)

  return (
    <TooltipProvider delay={200}>
      <Dialog open={open} onOpenChange={onOpenChange}>
        {/* Content */}
        <DialogContent
          className="flex h-[min(88svh,50rem)] max-w-[calc(100vw-1.5rem)] flex-col gap-0 overflow-hidden p-0 **:data-[slot=dialog-close]:top-4 **:data-[slot=dialog-close]:right-4 sm:max-w-4xl lg:max-w-[65rem]"
          initialFocus={false}
        >
          {/* Mounted with the popup, so every open starts from the account as
              seeded, as the block's uncontrolled fields did. */}
          <AccountSettingsForm
            activeTab={activeTab}
            onActiveTabChange={onActiveTabChange}
            isMobile={isMobile}
            onClose={() => onOpenChange(false)}
          />
        </DialogContent>
      </Dialog>
    </TooltipProvider>
  )
}

function AccountSettingsForm({
  activeTab,
  onActiveTabChange,
  isMobile,
  onClose,
}: {
  activeTab: ProfileDialogTab
  onActiveTabChange: (tab: ProfileDialogTab) => void
  isMobile: boolean
  onClose: () => void
}) {
  // React Hook Form with the schema's resolver, shadcn's form pattern: it
  // validates on submit and then on every change. The values live here, not
  // in the fields, so an edit survives a switch to another tab.
  const { theme, setTheme } = useTheme()
  const form = useForm<AccountSettingsValues>({
    resolver: zodResolver(accountSettingsSchema),
    // 对话框随打开重新挂载，初始值取当前主题与已存落地页。
    defaultValues: preferenceDefaults(theme ?? "system"),
    // Only the open tab's fields are mounted, and the form would focus the
    // first refused field it registered, on whichever tab, mounted or not. A
    // refused save opens that field's tab and focuses it instead, below.
    shouldFocusError: false,
  })

  const submit = form.handleSubmit(
    // 保存真生效：主题走 next-themes（立即切换），落地页写 localStorage
    // 由登录成功后的跳转读取。
    (values) => {
      setTheme(values.theme)
      window.localStorage.setItem(LANDING_STORAGE_KEY, values.landingView)
      toast.success("偏好已保存")
      onClose()
    },
    (errors) => {
      const first = firstRefused(errors)
      if (!first) return
      // The tab renders now, so its fields are mounted for the focus.
      if (first.tab !== activeTab) {
        flushSync(() => onActiveTabChange(first.tab))
      }
      form.setFocus(first.name)
    }
  )

  const activeTabDetails =
    PROFILE_DIALOG_TABS.find((tab) => tab.value === activeTab) ??
    PROFILE_DIALOG_TABS[0]

  return (
    <form
      id={FORM_ID}
      noValidate
      className={cn("flex min-h-0 flex-1 flex-col", FIELD_LABEL_LINE)}
      onSubmit={submit}
    >
      <Tabs
        value={activeTab}
        onValueChange={(value) => onActiveTabChange(value as ProfileDialogTab)}
        orientation={isMobile ? "horizontal" : "vertical"}
        className="min-h-0 flex-1 flex-col gap-0 lg:flex-row lg:items-stretch"
      >
        <SidebarRail activeValue={activeTab} isMobile={isMobile} />

        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          {/* Header */}
          <DialogHeader className="shrink-0 gap-0 px-6 py-0 text-left">
            <div
              className={cn(
                DIALOG_INSET_SEPARATOR_CLASS,
                "flex flex-col gap-1.5 border-b py-4 pr-12"
              )}
            >
              <DialogTitle>{activeTabDetails.title}</DialogTitle>
              <DialogDescription>
                {activeTabDetails.description}
              </DialogDescription>
            </div>
          </DialogHeader>

          {/* Panels */}
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <DialogTabPanel value="profile">
              <ProfileTabContent />
            </DialogTabPanel>

            <DialogTabPanel value="preferences">
              <PreferencesTabContent control={form.control} />
            </DialogTabPanel>
          </div>

          {/* Footer */}
          <DialogFooter className="m-0 border-0 bg-transparent! px-6 py-0">
            <div
              className={cn(
                DIALOG_INSET_SEPARATOR_CLASS,
                "flex shrink-0 items-center justify-end gap-2 border-t py-4"
              )}
            >
              <Button type="button" variant="outline" onClick={onClose}>
                {PROFILE_DIALOG_SURFACE.cancelLabel}
              </Button>
              <Button type="submit" form={FORM_ID}>
                {PROFILE_DIALOG_SURFACE.saveLabel}
              </Button>
            </div>
          </DialogFooter>
        </div>
      </Tabs>
    </form>
  )
}

function SidebarRail({
  activeValue,
  isMobile,
}: {
  activeValue: ProfileDialogTab
  isMobile: boolean
}) {
  return (
    <aside className="flex shrink-0 flex-col border-b bg-muted/20 py-3 pr-12 pl-5 lg:min-h-0 lg:w-56 lg:self-stretch lg:border-r lg:border-b-0 lg:py-4 lg:pr-5">
      <div className="min-w-0">
        {/* Bleed left only so the scroll viewport ends at the aside's pr-12, keeping the tabs clear of the dialog close button at every scroll position. */}
        {isMobile ? (
          <div className="-ml-5 [scrollbar-width:none] overflow-x-auto overflow-y-hidden py-1 pl-5 [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
            {/* Mira's list sets `group-data-horizontal/tabs:h-8`, which outranks
                the block's h-auto and stretched each tab to 31px; restated under
                the same variant so the strip is 30px, as on reui.io. */}
            <TabsList className="h-auto w-max min-w-max justify-start gap-1 bg-transparent p-0 group-data-horizontal/tabs:h-auto">
              {PROFILE_DIALOG_TABS.map((tab) => (
                <SidebarTrigger
                  key={tab.value}
                  tab={tab}
                  activeValue={activeValue}
                />
              ))}
            </TabsList>
          </div>
        ) : (
          <TabsList className="h-auto w-full flex-col items-stretch gap-1 bg-transparent p-0">
            {PROFILE_DIALOG_TABS.map((tab) => (
              <SidebarTrigger
                key={tab.value}
                tab={tab}
                activeValue={activeValue}
              />
            ))}
          </TabsList>
        )}
      </div>
    </aside>
  )
}

function SidebarTrigger({
  tab,
  activeValue,
}: {
  tab: (typeof PROFILE_DIALOG_TABS)[number]
  activeValue: ProfileDialogTab
}) {
  return (
    <TabsTrigger
      value={tab.value}
      className={cn(
        // Mira's trigger sets `group-data-vertical/tabs:py-[calc(--spacing(1.25))]`,
        // which outranks the block's plain py-1.5 on the rail; restated under the
        // same variant so each tab is 30px, as on reui.io.
        "w-full justify-start gap-3 px-3 py-1.5 shadow-none group-data-vertical/tabs:py-1.5",
        activeValue === tab.value ? "bg-muted!" : "bg-transparent"
      )}
    >
      {tab.icon}
      <span className="truncate">{tab.label}</span>
    </TabsTrigger>
  )
}

function DialogTabPanel({
  value,
  children,
}: {
  value: ProfileDialogTab
  children: ReactNode
}) {
  return (
    <TabsContent
      value={value}
      className="mt-0 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
    >
      <ScrollArea
        className={cn(
          "min-h-0 flex-1",
          "**:data-[slot=scroll-area-scrollbar]:opacity-0 **:data-[slot=scroll-area-scrollbar]:transition-opacity **:data-[slot=scroll-area-scrollbar]:duration-150 hover:**:data-[slot=scroll-area-scrollbar]:opacity-100"
        )}
      >
        {children}
      </ScrollArea>
    </TabsContent>
  )
}
