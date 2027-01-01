declare module 'node-cron' {
  interface ScheduleOptions {
    timezone?: string;
  }
  interface Task {
    stop: () => void;
  }
  function schedule(expression: string, func: () => void, options?: ScheduleOptions): Task;
  export default { schedule };
}
