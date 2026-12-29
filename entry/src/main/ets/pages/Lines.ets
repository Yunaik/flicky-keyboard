/** The lines of a long list; only the visible ones are drawn. */
export class Lines<T> implements IDataSource {
  private lines: T[] = [];
  private listeners: DataChangeListener[] = [];

  show(lines: T[]): void {
    this.lines = lines;
    this.listeners.forEach((listener: DataChangeListener) => listener.onDataReloaded());
  }

  totalCount(): number {
    return this.lines.length;
  }

  getData(index: number): T {
    return this.lines[index];
  }

  registerDataChangeListener(listener: DataChangeListener): void {
    this.listeners.push(listener);
  }

  unregisterDataChangeListener(listener: DataChangeListener): void {
    this.listeners = this.listeners.filter((other: DataChangeListener) => other !== listener);
  }
}
