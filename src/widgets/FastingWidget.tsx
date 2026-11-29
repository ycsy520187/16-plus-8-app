import type { FastingWidgetProps } from './types';

// Web 端空实现兜底（桌面组件仅在 iOS / Android 真机生效）
const FastingWidget = {
  updateSnapshot: (_props: FastingWidgetProps) => {},
  updateTimeline: (_entries: { date: Date; props: FastingWidgetProps }[]) => {},
  reload: () => {},
};

export default FastingWidget;
