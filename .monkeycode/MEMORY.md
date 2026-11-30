# User Instruction Memory

This file records user instructions, preferences, and teachings for reference in future interactions.

## Entries

### User Instruction Entry

- Date: 2026-11-30
- Context: 部署演示站与持续迭代过程中
- Instructions:
  - 每次交付演示站前必须编译前端：在 `webui` 执行 `npx tsc -b && npm run build`，确认 `webui/dist` 已更新后再编译 Go 或部署。
  - 所有编译、构建任务放入受管理的后台终端执行，并设置合理的内存与 CPU 上限，避免本机资源失控。