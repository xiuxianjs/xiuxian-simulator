export function petLifeText(seconds: number) {
  if (seconds <= 0) {
    return '0 秒';
  }
  if (seconds >= 86400) {
    return `${Math.floor(seconds / 86400)} 天 ${Math.floor((seconds % 86400) / 3600)} 小时`;
  }
  if (seconds >= 60) {
    return `${Math.floor(seconds / 3600)} 小时 ${Math.floor((seconds % 3600) / 60)} 分钟`;
  }

  return `${seconds} 秒`;
}
