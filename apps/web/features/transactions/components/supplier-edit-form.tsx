"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useRouter } from "next/navigation"
import { Controller, useForm } from "react-hook-form"
import { toast } from "sonner"

import {
  categoryOfGrade,
  supplierUpdateSchema,
  type SupplierStatus,
  type SupplierUpdateInput,
} from "@pcn/contracts"
import { Button } from "@/components/ui/button"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

import type { AuditEvent, SupplierSaved } from "./data-types"

/**
 * 供应商档案编辑表单（写操作试点）。
 *
 * 提供 6 个字段：分级 / 定点状态 / 联系人 / 电话 / 地址 / 供货物资。
 * 名称是考察与产地的隐式关联键，rating/lead_time 仍放第二批。
 * 校验与 API 共用 @pcn/contracts 的 supplierUpdateSchema。
 */

type Supplier = NonNullable<AuditEvent["supplier"]>

const CATEGORY_OPTIONS = [
  { value: "UNGRADED", label: "未分级" },
  { value: "A", label: "A 级" },
  { value: "B", label: "B 级" },
  { value: "C", label: "C 级" },
] as const

const STATUS_OPTIONS: { value: SupplierStatus; label: string }[] = [
  { value: "已定点", label: "已定点" },
  { value: "非定点", label: "非定点" },
]

function toForm(supplier: Supplier): SupplierUpdateInput {
  return {
    category: categoryOfGrade(supplier.grade),
    status: supplier.designated === "已定点" ? "已定点" : "非定点",
    contact: supplier.contact === "—" ? "" : supplier.contact,
    phone: supplier.phone === "—" ? "" : supplier.phone,
    address: supplier.address === "—" ? "" : supplier.address,
    materials: supplier.materials === "—" ? "" : supplier.materials,
    version: supplier.version,
  }
}

export function SupplierEditForm({
  supplier,
  onSaved,
  onCancel,
}: {
  supplier: Supplier
  /** 成功保存后把服务端的最新值交给上层，抽屉与表格立即回显。 */
  onSaved: (updated: SupplierSaved) => void
  onCancel: () => void
}) {
  const router = useRouter()
  const form = useForm<SupplierUpdateInput>({
    resolver: zodResolver(supplierUpdateSchema),
    defaultValues: toForm(supplier),
  })
  const saving = form.formState.isSubmitting

  async function onSubmit(values: SupplierUpdateInput) {
    try {
      const res = await fetch(`/api/suppliers/${supplier.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(values),
      })
      const data = (await res.json().catch(() => null)) as
        | {
            ok?: boolean
            error?: string
            conflict?: boolean
            supplier?: SupplierSaved
            issues?: { field: string; message: string }[]
          }
        | null

      if (res.status === 200 && data?.ok) {
        toast.success("供应商档案已保存")
        if (data.supplier) {
          onSaved({
            id: supplier.id,
            category: data.supplier.category ?? values.category,
            status: data.supplier.status ?? values.status,
            designated: data.supplier.designated ?? "",
            contact: data.supplier.contact ?? values.contact,
            phone: data.supplier.phone ?? values.phone,
            address: data.supplier.address ?? values.address,
            materials: data.supplier.materials ?? values.materials,
            version: data.supplier.version ?? values.version + 1,
          })
        } else {
          onSaved({
            ...values,
            id: supplier.id,
            designated: values.status === "已定点" ? "定点" : "非定点",
          })
        }
        router.refresh()
        return
      }

      if (res.status === 409) {
        toast.error(data?.error ?? "该供应商已被其他人修改，已刷新最新数据")
        if (data?.supplier) {
          const latest = data.supplier
          form.reset({
            category:
              latest.category === "A" || latest.category === "B" || latest.category === "C"
                ? latest.category
                : "",
            status: latest.status === "已定点" ? "已定点" : "非定点",
            contact: latest.contact ?? "",
            phone: latest.phone ?? "",
            address: latest.address ?? "",
            materials: latest.materials ?? "",
            version: latest.version ?? 0,
          })
        }
        router.refresh()
        return
      }

      if (res.status === 400 && data?.issues?.length) {
        for (const issue of data.issues) {
          if (issue.field in values) {
            form.setError(issue.field as keyof SupplierUpdateInput, {
              message: issue.message,
            })
          }
        }
        toast.error("请检查填写内容")
        return
      }

      if (res.status === 503) {
        toast.error(data?.error ?? "供应商编辑功能尚未开启")
        return
      }

      if (res.status === 403) {
        toast.error("没有权限修改供应商档案")
        return
      }

      toast.error(data?.error ?? "保存失败，请稍后重试")
    } catch {
      toast.error("网络异常，保存失败")
    }
  }

  return (
    <form
      className="flex flex-col gap-4 px-5 py-4"
      onSubmit={form.handleSubmit(onSubmit)}
      noValidate
    >
      <FieldGroup className="gap-4">
        <Controller
          control={form.control}
          name="category"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="supplier-edit-category">分级</FieldLabel>
              <Select
                value={field.value === "" ? "UNGRADED" : field.value}
                onValueChange={(next) =>
                  field.onChange(next === "UNGRADED" ? "" : next)
                }
              >
                <SelectTrigger
                  id="supplier-edit-category"
                  className="w-full"
                  aria-invalid={fieldState.invalid}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent align="start" alignItemWithTrigger={false}>
                  <SelectGroup>
                    {CATEGORY_OPTIONS.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              {fieldState.error ? (
                <FieldError>{fieldState.error.message}</FieldError>
              ) : null}
            </Field>
          )}
        />

        <Controller
          control={form.control}
          name="status"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="supplier-edit-status">定点状态</FieldLabel>
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger
                  id="supplier-edit-status"
                  className="w-full"
                  aria-invalid={fieldState.invalid}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent align="start" alignItemWithTrigger={false}>
                  <SelectGroup>
                    {STATUS_OPTIONS.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              {fieldState.error ? (
                <FieldError>{fieldState.error.message}</FieldError>
              ) : null}
            </Field>
          )}
        />

        <Field data-invalid={form.formState.errors.contact ? true : undefined}>
          <FieldLabel htmlFor="supplier-edit-contact">联系人</FieldLabel>
          <Input
            id="supplier-edit-contact"
            maxLength={40}
            placeholder="未填写"
            aria-invalid={form.formState.errors.contact ? true : undefined}
            {...form.register("contact")}
          />
          {form.formState.errors.contact ? (
            <FieldError>{form.formState.errors.contact.message}</FieldError>
          ) : null}
        </Field>

        <Field data-invalid={form.formState.errors.phone ? true : undefined}>
          <FieldLabel htmlFor="supplier-edit-phone">电话</FieldLabel>
          <Input
            id="supplier-edit-phone"
            type="tel"
            maxLength={40}
            placeholder="未填写"
            aria-invalid={form.formState.errors.phone ? true : undefined}
            {...form.register("phone")}
          />
          {form.formState.errors.phone ? (
            <FieldError>{form.formState.errors.phone.message}</FieldError>
          ) : null}
        </Field>

        <Field data-invalid={form.formState.errors.address ? true : undefined}>
          <FieldLabel htmlFor="supplier-edit-address">地址</FieldLabel>
          <Input
            id="supplier-edit-address"
            maxLength={200}
            placeholder="未填写"
            aria-invalid={form.formState.errors.address ? true : undefined}
            {...form.register("address")}
          />
          {form.formState.errors.address ? (
            <FieldError>{form.formState.errors.address.message}</FieldError>
          ) : null}
        </Field>

        <Field data-invalid={form.formState.errors.materials ? true : undefined}>
          <FieldLabel htmlFor="supplier-edit-materials">供货物资</FieldLabel>
          <Input
            id="supplier-edit-materials"
            maxLength={200}
            placeholder="多个物资用「、」分隔，如 H08GX、H04GX"
            aria-invalid={form.formState.errors.materials ? true : undefined}
            {...form.register("materials")}
          />
          {form.formState.errors.materials ? (
            <FieldError>{form.formState.errors.materials.message}</FieldError>
          ) : null}
        </Field>
      </FieldGroup>

      <div className="flex items-center justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onCancel}
          disabled={saving}
        >
          取消
        </Button>
        <Button type="submit" size="sm" disabled={saving}>
          {saving ? "保存中…" : "保存"}
        </Button>
      </div>
    </form>
  )
}
