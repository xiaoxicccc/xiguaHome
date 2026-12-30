import { Table, type TableColumn } from "animal-island-ui";

interface StatTableProps<T> {
  columns: TableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
}

/**
 * 英雄详情里的数据表统一封装。
 * island Table 的泛型默认是 Record，这里集中做一次转换，业务侧保持强类型。
 */
export default function StatTable<T extends object>({ columns, rows, rowKey }: StatTableProps<T>) {
  return (
    <Table
      className="stat-table"
      columns={columns as TableColumn[]}
      dataSource={rows as Record<string, unknown>[]}
      rowKey={(row) => rowKey(row as T)}
      scroll={{ x: 620 }}
    />
  );
}
