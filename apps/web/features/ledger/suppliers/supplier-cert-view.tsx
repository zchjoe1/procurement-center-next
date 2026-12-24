"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  CalendarX2,
  ChevronRight,
  Clock,
  Download,
  FileText,
  Plus,
  Search,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import {
  useTable,
  type ColumnDef,
  type PaginationState,
} from "@tanstack/react-table";

import { Badge } from "@/components/reui/badge";
import {
  DataGrid,
  dataGridFeatures,
  type DataGridFeatures,
} from "@/components/reui/data-grid/data-grid";
import { DataGridPagination } from "@/components/reui/data-grid/data-grid-pagination";
import { DataGridScrollArea } from "@/components/reui/data-grid/data-grid-scroll-area";
import { DataGridTable } from "@/components/reui/data-grid/data-grid-table";
import {
  Frame,
  FrameFooter,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame";
import { IconTile } from "@/components/reui/icon-tile";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { cn } from "cn";
import { KPI_TONE, type KpiTone } from "@/features/suppliers/supplier-kpi-tone";
import {
  SupplierDocUploadDialog,
  type SupplierOption,
} from "@/features/transactions/components/supplier-doc-upload-dialog";
import type { CertRow, CertStatus, SupplierCertData } from "@/lib/supplier-certs";

type StatusFilter = "all" | CertStatus;

/** 状态标签：颜色走 ReUI Badge 变体，不新造色。 */
function StatusBadge({ row }: { row: CertRow }) {
  if (row.status === "expired") {
    return (
      <Badge variant="destructive-light">
        已过期 {Math.abs(row.daysLeft ?? 0)} 天
      </Badge>
    );
  }
  if (row.status === "due") {
    return (
      <Badge variant="warning-light">
        {row.daysLeft === 0 ? "今天到期" : `${row.daysLeft} 天后到期`}
      </Badge>
    );
  }
  if (row.status === "noExpiry") {
    return <Badge variant="outline">无到期日</Badge>;
  }
  return <Badge variant="success-light">有效</Badge>;
}

/** 到期日下方的第二行：超期 / 剩 N 天 / 未填。 */
function expiryNote(
  row: CertRow
): { text: string; className: string } | null {
  if (!row.expiryDate) {
    return { text: "未填到期日", className: "text-muted-foreground" };
  }
  if (row.daysLeft === null) {
    return { text: "日期无法解析", className: "text-muted-foreground" };
  }
  if (row.status === "expired") {
    return {
      text: `超期 ${Math.abs(row.daysLeft)} 天`,
      className: "text-destructive font-medium",
    };
  }
  if (row.status === "due") {
    return {
      text: `剩 ${row.daysLeft} 天`,
      className: "text-warning-foreground dark:text-warning font-medium",
    };
  }
  return {
    text: `剩 ${row.daysLeft} 天`,
    className: "text-muted-foreground",
  };
}


/** 原件文件地址：查看（inline）/ 下载（attachment）。 */
function docFileHref(row: CertRow, download = false) {
  const base = `/api/suppliers/${row.supplierId}/docs/${row.id}/file`;
  return download ? `${base}?download=1` : base;
}

const DOC_ACTION_CLASS =
  "border-border text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring inline-flex size-7 shrink-0 items-center justify-center border transition-colors focus-visible:ring-2 focus-visible:outline-none";

function DocActions({ row }: { row: CertRow }) {
  if (!row.filename) {
    return (
      <span className="text-muted-foreground text-xs" title="该证件没有原件文件">
        —
      </span>
    );
  }
  const label = row.name || row.type || "证件";
  return (
    <div className="flex items-center gap-1">
      <a
        href={docFileHref(row)}
        target="_blank"
        rel="noreferrer"
        className={DOC_ACTION_CLASS}
        aria-label={`查看 ${label} 原件`}
        title="查看原件"
      >
        <FileText className="size-3.5" aria-hidden="true" />
      </a>
      <a
        href={docFileHref(row, true)}
        className={DOC_ACTION_CLASS}
        aria-label={`下载 ${label}`}
        title="下载原件"
      >
        <Download className="size-3.5" aria-hidden="true" />
      </a>
    </div>
  );
}

const CSV_STATUS: Record<CertStatus, string> = {
  valid: "有效",
  due: "30 天内到期",
  expired: "已过期",
  noExpiry: "无到期日",
};

function csvCell(value: string | number): string {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** 导出当前筛选结果为 CSV（UTF-8 BOM，Excel 直接打开不乱码）。 */
function downloadCertsCsv(rows: CertRow[]) {
  const head = ["供应商", "定点状态", "证件类型", "证件名称", "证号", "发证日期", "到期日", "剩余天数", "状态"];
  const lines = rows.map((row) =>
    [
      row.supplier,
      row.designated,
      row.type,
      row.name,
      row.certNo ?? "",
      row.issuedDate,
      row.expiryDate,
      row.daysLeft === null ? "" : row.daysLeft,
      CSV_STATUS[row.status],
    ]
      .map(csvCell)
      .join(",")
  );
  const csv = "\ufeff" + [head.join(","), ...lines].join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `供应商资质-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function createColumns(): ColumnDef<DataGridFeatures, CertRow>[] {
  return [
    {
      id: "supplier",
      accessorKey: "supplier",
      header: "供应商",
      cell: ({ row }) => (
        <div className="flex min-w-0 flex-col">
          <span
            className="truncate text-[13px] leading-4 font-medium"
            title={row.original.supplier}
          >
            {row.original.supplier}
          </span>
          {row.original.designated ? (
            <span className="text-muted-foreground mt-0.5 text-xs leading-4">
              {row.original.designated}
            </span>
          ) : null}
        </div>
      ),
      size: 232,
    },
    {
      id: "typeName",
      accessorFn: (row) => `${row.type} ${row.name}`,
      header: "证件类型与名称",
      cell: ({ row }) => (
        <div className="flex min-w-0 items-center gap-2">
          <Badge
            variant="outline"
            size="sm"
            className="shrink-0 font-mono text-[10px] tracking-wide"
          >
            {row.original.type || "未分类"}
          </Badge>
          <span
            className="min-w-0 truncate text-[13px]"
            title={row.original.name}
          >
            {row.original.name}
          </span>
        </div>
      ),
      size: 340,
    },
    {
      id: "certNo",
      accessorKey: "certNo",
      header: "证号",
      cell: ({ row }) =>
        row.original.certNo ? (
          <span className="text-muted-foreground font-mono text-xs">
            {row.original.certNo}
          </span>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
      size: 212,
    },
    {
      id: "expiry",
      accessorKey: "expiryDate",
      header: () => (
        <span className="inline-flex items-center gap-1">
          到期日
          <span aria-hidden="true" className="text-[10px] leading-none">
            ↑
          </span>
        </span>
      ),
      cell: ({ row }) => {
        const note = expiryNote(row.original);
        return (
          <div className="flex flex-col">
            <span className="text-[13px] tabular-nums">
              {row.original.expiryDate || "—"}
            </span>
            {note ? (
              <span
                className={cn("mt-0.5 text-[11px] leading-3.5", note.className)}
              >
                {note.text}
              </span>
            ) : null}
          </div>
        );
      },
      size: 136,
    },
    {
      id: "status",
      accessorKey: "status",
      header: "状态",
      cell: ({ row }) => <StatusBadge row={row.original} />,
      size: 148,
    },
    {
      id: "actions",
      header: "原件",
      enableSorting: false,
      enableResizing: false,
      enableHiding: false,
      size: 82,
      cell: ({ row }) => <DocActions row={row.original} />,
    },
  ];
}

function KpiCard({
  label,
  icon,
  tone,
  value,
  footnote,
}: {
  label: string;
  icon: React.ReactNode;
  tone: KpiTone;
  value: number;
  footnote: string;
}) {
  const style = KPI_TONE[tone];
  return (
    <Frame dense>
      <FramePanel
        className={cn(
          "flex h-full min-h-23 flex-col gap-2.5 px-4 py-3.5",
          style.panel
        )}
      >
        <span className="text-foreground/70 flex items-center gap-2 text-xs">
          <IconTile variant="soft" size="xs" className={style.tile}>
            {icon}
          </IconTile>
          {label}
        </span>
        <span
          className={cn(
            "text-[21px] leading-none font-semibold tracking-tight tabular-nums @2xl:text-2xl",
            style.ink
          )}
        >
          {value}
          <span className="ml-0.5 align-baseline text-sm font-medium">张</span>
        </span>
        <div
          className="text-muted-foreground mt-auto line-clamp-2 text-xs leading-4"
          title={footnote}
        >
          {footnote}
        </div>
      </FramePanel>
    </Frame>
  );
}

/** 手机端证件卡片：每张证一段，供应商与状态同行，下面三行信息。 */
function CertCard({ row }: { row: CertRow }) {
  const note = expiryNote(row);
  return (
    <div className="border-border flex flex-col gap-2 border-b px-4 py-3 last:border-b-0">
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 flex-1 truncate text-[13px] font-medium">
          {row.supplier}
        </span>
        <StatusBadge row={row} />
      </div>
      <div className="flex min-w-0 items-center gap-2">
        <Badge
          variant="outline"
          size="sm"
          className="shrink-0 font-mono text-[10px] tracking-wide"
        >
          {row.type || "未分类"}
        </Badge>
        <span className="min-w-0 truncate text-xs text-foreground/80">
          {row.name}
        </span>
      </div>
      <div className="flex min-w-0 items-center gap-2 text-xs">
        <span className="text-muted-foreground shrink-0">证号</span>
        <span className="text-muted-foreground truncate font-mono text-[11px]">
          {row.certNo || "—"}
        </span>
      </div>
      <div className="flex min-w-0 items-center gap-2 text-xs">
        <span className="text-muted-foreground shrink-0">到期</span>
        <span className="font-medium tabular-nums">
          {row.expiryDate || "—"}
        </span>
        {note ? (
          <span className={cn("ml-auto shrink-0 text-[11px]", note.className)}>
            {note.text}
          </span>
        ) : null}
      </div>
      <div className="flex items-center justify-end gap-1">
        <DocActions row={row} />
      </div>
    </div>
  );
}

export function SupplierCertView({
  data,
  canUpload = false,
  supplierOptions,
}: {
  data: SupplierCertData;
  /** 仅 admin 显示上传证件入口（与供应商抽屉同口径）。 */
  canUpload?: boolean;
  supplierOptions?: SupplierOption[];
}) {
  const router = useRouter();
  const [uploadOpen, setUploadOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [type, setType] = useState("all");
  const [group, setGroup] = useState<"none" | "supplier" | "type">("none");
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 25,
  });
  const columns = useMemo(() => createColumns(), []);

  const types = useMemo(() => {
    const set = new Set<string>();
    for (const row of data.rows) {
      if (row.type) set.add(row.type);
    }
    return [...set].sort((a, b) => a.localeCompare(b, "zh-CN"));
  }, [data.rows]);

  const filteredRows = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    return data.rows.filter((row) => {
      if (status !== "all" && row.status !== status) return false;
      if (type !== "all" && row.type !== type) return false;
      if (!keyword) return true;
      return `${row.supplier} ${row.type} ${row.name} ${row.certNo ?? ""}`
        .toLowerCase()
        .includes(keyword);
    });
  }, [data.rows, search, status, type]);

  // 当前筛选若只剩一家供应商，打开上传弹窗时默认带入，省一次选择。
  const defaultSupplierId = useMemo(() => {
    const ids = new Set(filteredRows.map((row) => String(row.supplierId)));
    if (ids.size !== 1) return "";
    const only = [...ids][0];
    return !supplierOptions || supplierOptions.some((item) => item.id === only) ? only : "";
  }, [filteredRows, supplierOptions]);

  const grouped = useMemo(() => {
    if (group === "none") return [];
    const map = new Map<string, CertRow[]>();
    for (const row of filteredRows) {
      const key = group === "supplier" ? row.supplier : row.type || "未分类";
      const list = map.get(key) ?? [];
      list.push(row);
      map.set(key, list);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0], "zh-CN"));
  }, [filteredRows, group]);

  const table = useTable({
    features: dataGridFeatures,
    data: filteredRows,
    columns,
    getRowId: (row) => String(row.id),
    state: { pagination },
    onPaginationChange: setPagination,
  });
  const pageRows = table.getRowModel().rows.map((row) => row.original);

  const overdue = data.rows.filter((row) => row.status === "expired");
  const dueSoon = data.rows.filter((row) => row.status === "due");
  const alertRows = [...overdue, ...dueSoon];
  const maxOverdue = overdue.reduce(
    (max, row) =>
      Math.max(max, row.daysLeft !== null ? Math.abs(row.daysLeft) : 0),
    0
  );
  const worstOverdue = overdue.find(
    (row) => row.daysLeft !== null && Math.abs(row.daysLeft) === maxOverdue
  );

  function resetPage() {
    setPagination((current) => ({ ...current, pageIndex: 0 }));
  }
  function selectStatus(next: StatusFilter) {
    setStatus(next);
    resetPage();
  }
  function selectType(next: string) {
    setType(next);
    resetPage();
  }
  function changeSearch(next: string) {
    setSearch(next);
    resetPage();
  }
  function clearFilters() {
    setSearch("");
    setStatus("all");
    setType("all");
    resetPage();
  }

  const statusOptions: {
    value: StatusFilter;
    label: string;
    count: number;
    dot?: string;
  }[] = [
    { value: "all", label: "全部", count: data.total },
    { value: "valid", label: "有效", count: data.valid, dot: "bg-success" },
    { value: "due", label: "30 天内", count: data.due, dot: "bg-warning" },
    {
      value: "expired",
      label: "已过期",
      count: data.expired,
      dot: "bg-destructive",
    },
    {
      value: "noExpiry",
      label: "无到期日",
      count: data.noExpiry,
      dot: "bg-muted-foreground/50",
    },
  ];

  const hasAlert = alertRows.length > 0;
  const alertIsExpired = data.expired > 0;
  const worstLabel = worstOverdue
    ? `最久超期 ${maxOverdue} 天 · ${worstOverdue.supplier}${
        worstOverdue.type ? ` ${worstOverdue.type}` : ""
      }`
    : "当前无过期证件";

  return (
    <div className="@container flex min-w-0 flex-col gap-3">
      <h1 className="sr-only">资质管理</h1>

      <div className="grid grid-cols-2 gap-3 @2xl:grid-cols-4">
        <KpiCard
          label="有效"
          icon={<ShieldCheck />}
          tone="success"
          value={data.valid}
          footnote={`未过期且未临期 · 不含无到期日 ${data.noExpiry} 张`}
        />
        <KpiCard
          label="30 天内到期"
          icon={<Clock />}
          tone="warning"
          value={data.due}
          footnote={
            data.due > 0
              ? `含今天到期 · 最近 ${dueSoon[0]?.daysLeft ?? 0} 天后到期`
              : "含今天到期 · 当前无临期证件"
          }
        />
        <KpiCard
          label="已过期"
          icon={<TriangleAlert />}
          tone="destructive"
          value={data.expired}
          footnote={worstLabel}
        />
        <KpiCard
          label="无到期日"
          icon={<CalendarX2 />}
          tone="muted"
          value={data.noExpiry}
          footnote="备注未填到期日 · 不计入有效也不预警"
        />
      </div>

      {hasAlert ? (
        <div
          role="status"
          className={cn(
            "flex min-h-10 flex-wrap items-center gap-x-2 gap-y-1.5 border px-3 py-2 text-xs",
            alertIsExpired
              ? "border-destructive/30 bg-destructive/5 text-destructive-foreground dark:text-destructive"
              : "border-warning/30 bg-warning/5 text-warning-foreground dark:text-warning"
          )}
        >
          <TriangleAlert
            className={cn(
              "size-3.5 shrink-0",
              alertIsExpired ? "text-destructive" : "text-warning"
            )}
            aria-hidden="true"
          />
          <span className="font-semibold">
            {alertIsExpired
              ? `${data.expired} 张证件已过期`
              : `${data.due} 张证件 30 天内到期`}
            {alertIsExpired && data.due > 0
              ? `、${data.due} 张 30 天内到期`
              : ""}
          </span>
          <span className="hidden min-w-0 flex-wrap items-center gap-1.5 @2xl:flex">
            {alertRows.slice(0, 4).map((row) => (
              <span
                key={row.id}
                className="border-border bg-card inline-flex items-center gap-1 border px-1.5 py-0.5 text-[11px] text-foreground"
              >
                {row.supplier} · {row.type || row.name} ·{" "}
                {row.status === "expired"
                  ? `超期 ${Math.abs(row.daysLeft ?? 0)} 天`
                  : `剩 ${row.daysLeft ?? 0} 天`}
              </span>
            ))}
            {alertRows.length > 4 ? (
              <span className="text-foreground/70">
                等 {alertRows.length} 张
              </span>
            ) : null}
          </span>
          <button
            type="button"
            onClick={() => selectStatus(alertIsExpired ? "expired" : "due")}
            className="focus-visible:ring-ring ml-auto inline-flex shrink-0 items-center gap-1 text-[11.5px] font-semibold underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:outline-none"
          >
            {alertIsExpired ? "只看已过期" : "只看临期"}
            <ChevronRight className="size-3" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <DataGrid table={table} recordCount={filteredRows.length}>
        <Frame>
          <FrameHeader className="flex-row flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <IconTile size="sm">
                <ShieldCheck />
              </IconTile>
              <div className="min-w-0">
                <FrameTitle>供应商资质证件</FrameTitle>
                <p className="text-muted-foreground mt-0.5 text-xs">
                  只统计未被替代的 cert 证件，涉及 {data.suppliers} 家供应商；
                  调查评价表不在本页
                </p>
              </div>
            </div>
            {canUpload && supplierOptions ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0"
                onClick={() => setUploadOpen(true)}
              >
                <Plus className="size-3.5" aria-hidden="true" />
                上传证件
              </Button>
            ) : null}
          </FrameHeader>
          <FramePanel className="p-0">
            <div className="border-border flex flex-col gap-2 border-b px-4 py-2.5 @3xl:min-h-12 @3xl:flex-row @3xl:items-center @3xl:gap-2 @3xl:py-0">
              <div className="flex items-center gap-2 @3xl:contents">
                <div className="relative min-w-0 flex-1 @3xl:w-[272px] @3xl:flex-none">
                  <Search
                    className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={search}
                    onChange={(event) => changeSearch(event.target.value)}
                    placeholder="搜索供应商、证件名称或证号"
                    aria-label="搜索供应商、证件名称或证号"
                    className="border-border bg-card placeholder:text-muted-foreground focus-visible:ring-ring h-8 w-full border pr-2.5 pl-8 text-xs focus-visible:ring-2 focus-visible:outline-none"
                  />
                </div>
                <div className="shrink-0 @3xl:order-3 @3xl:ml-auto">
                  <Select
                    value={type}
                    onValueChange={(value) => {
                      if (value) selectType(String(value))
                    }}
                  >
                    <SelectTrigger
                      aria-label="按证件类型筛选"
                      className="border-border bg-card h-8 w-fit min-w-24 justify-between px-2.5 text-xs"
                    >
                      <SelectValue>
                        {type === "all" ? "全部类型" : type}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent align="start">
                      <SelectItem value="all">全部类型</SelectItem>
                      {types.map((item) => (
                        <SelectItem key={item} value={item}>
                          {item}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex shrink-0 items-center gap-2 @3xl:order-4">
                  <Select
                    value={group}
                    onValueChange={(value) => {
                      if (value) setGroup(value as "none" | "supplier" | "type")
                    }}
                  >
                    <SelectTrigger
                      aria-label="分组方式"
                      className="border-border bg-card h-8 w-fit min-w-24 justify-between px-2.5 text-xs"
                    >
                      <SelectValue>
                        {group === "none" ? "不分组" : group === "supplier" ? "按供应商" : "按类型"}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent align="start">
                      <SelectItem value="none">不分组</SelectItem>
                      <SelectItem value="supplier">按供应商</SelectItem>
                      <SelectItem value="type">按类型</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8"
                    disabled={filteredRows.length === 0}
                    onClick={() => downloadCertsCsv(filteredRows)}
                  >
                    <Download className="size-3.5" aria-hidden="true" />
                    导出
                  </Button>
                </div>
              </div>
              <div
                role="group"
                aria-label="按状态筛选"
                className="no-scrollbar flex items-center gap-1.5 overflow-x-auto @3xl:order-2"
              >
                {statusOptions.map((item) => {
                  const active = status === item.value;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => selectStatus(item.value)}
                      className={cn(
                        "focus-visible:ring-ring inline-flex h-7 shrink-0 items-center gap-1.5 border px-2.5 text-xs whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:outline-none",
                        active
                          ? "border-foreground bg-foreground font-semibold text-background"
                          : "border-border bg-card text-foreground/70 hover:bg-muted/50"
                      )}
                    >
                      {item.dot ? (
                        <span
                          aria-hidden="true"
                          className={cn("size-1.5 shrink-0", item.dot)}
                        />
                      ) : null}
                      {item.label}
                      <span
                        className={cn(
                          "text-[11px] tabular-nums",
                          active
                            ? "text-background/65"
                            : "text-muted-foreground"
                        )}
                      >
                        {item.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {filteredRows.length === 0 ? (
              <Empty className="py-16">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <Search />
                  </EmptyMedia>
                  <EmptyTitle>没有匹配的证件</EmptyTitle>
                  <EmptyDescription>
                    换个关键词，或清除状态 / 类型筛选后再看。
                  </EmptyDescription>
                </EmptyHeader>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={clearFilters}
                >
                  清除筛选
                </Button>
              </Empty>
            ) : group !== "none" ? (
              <div className="flex flex-col">
                {grouped.map(([key, rows]) => (
                  <section
                    key={key}
                    className="border-border border-b last:border-b-0"
                  >
                    <header className="bg-muted/40 flex items-center justify-between gap-2 px-4 py-2">
                      <span className="text-xs font-semibold">{key}</span>
                      <span className="text-muted-foreground text-[11px] tabular-nums">
                        {rows.length} 张
                      </span>
                    </header>
                    <ul className="divide-y">
                      {rows.map((row) => (
                        <li
                          key={row.id}
                          className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2"
                        >
                          {group === "type" ? (
                            <span className="text-muted-foreground min-w-0 max-w-44 shrink truncate text-xs">
                              {row.supplier}
                            </span>
                          ) : (
                            <Badge
                              variant="outline"
                              size="sm"
                              className="shrink-0 font-mono text-[10px] tracking-wide"
                            >
                              {row.type || "未分类"}
                            </Badge>
                          )}
                          <span
                            className="min-w-0 flex-1 truncate text-[13px]"
                            title={row.name}
                          >
                            {row.name}
                          </span>
                          <span className="text-muted-foreground hidden shrink-0 font-mono text-[11px] @2xl:inline">
                            {row.certNo || "—"}
                          </span>
                          <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                            {row.expiryDate || "无到期日"}
                          </span>
                          <StatusBadge row={row} />
                          <DocActions row={row} />
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            ) : (
              <>
                <div className="flex flex-col sm:hidden">
                  {pageRows.map((row) => (
                    <CertCard key={row.id} row={row} />
                  ))}
                </div>
                <div className="hidden sm:block">
                  <DataGridScrollArea>
                    <DataGridTable />
                  </DataGridScrollArea>
                </div>
              </>
            )}
          </FramePanel>
          {filteredRows.length > 0 && group === "none" ? (
            <FrameFooter>
              <DataGridPagination
                sizes={[10, 25, 50]}
                moreLimit={3}
                info="{from} - {to} / {count} 条证件"
              />
            </FrameFooter>
          ) : null}
        </Frame>
      </DataGrid>
      {canUpload && supplierOptions ? (
        <SupplierDocUploadDialog
          open={uploadOpen}
          onOpenChange={setUploadOpen}
          supplierOptions={supplierOptions}
          defaultSupplierId={defaultSupplierId}
          onUploaded={() => router.refresh()}
        />
      ) : null}
    </div>
  );
}
