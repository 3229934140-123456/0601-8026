# SSL证书管理系统

一个功能完整的SSL证书全生命周期管理平台，支持自动扫描、智能续期、风险评估、部署管理和报表统计。

## 功能特性

### 🔍 证书扫描与检测
- 自动扫描所有服务器SSL证书
- 检测证书有效性、链完整性
- 评估安全级别（高/中/低）
- 支持手动触发扫描和定时扫描

### 📋 证书管理
- 支持手动上传证书（PEM格式）
- 支持通过CSR申请新证书
- 自动校验证书与密钥匹配
- 部署到指定服务器
- 部署失败自动回滚并通知

### ⏰ 智能续期
- 到期前30天、7天、1天自动生成续期任务
- 根据证书重要性分配负责人
- 超期未处理自动升级通知上级
- 支持手动触发续期检查

### 🎫 工单系统
- 自动检测风险并生成整改工单
- 风险等级：高/中/低
- 工单状态跟踪（待处理/处理中/已解决）
- 支持手动创建工单

### 📊 报表中心
- 每日凌晨自动统计健康度
- 到期分布、部署成功率统计
- 支持PDF和Excel格式报告导出
- 操作日志查询与批量导出
- 历史趋势图表展示

### 🖥️ 多视图展示
- 总览仪表盘（健康度、统计卡片、趋势图）
- 证书列表（支持多维度筛选排序）
- 证书详情（基本信息、扫描历史、部署历史、趋势图）
- 工单管理、续期任务、服务器管理

## 技术架构

### 后端
- Node.js + Express
- SQLite 数据库
- node-forge（证书处理）
- node-cron（定时任务）
- PDFKit（PDF生成）
- ExcelJS（Excel生成）

### 前端
- React 18 + React Router
- Ant Design 5（UI组件库）
- ECharts（图表可视化）
- Axios（HTTP请求）
- dayjs（日期处理）

## 快速开始

### 前置要求
- Node.js >= 14
- npm >= 6

### 安装依赖

```bash
# 安装后端依赖
cd backend
npm install

# 安装前端依赖
cd ../frontend
npm install
```

### 启动系统

#### 方式一：使用启动脚本（Windows）
```bash
start.bat
```

#### 方式二：手动启动

**启动后端服务：**
```bash
cd backend
npm start
```
后端服务运行在 http://localhost:3001

**启动前端服务：**
```bash
cd frontend
npm start
```
前端服务运行在 http://localhost:3000

### 访问系统
在浏览器中打开 http://localhost:3000

## 项目结构

```
ssl-cert-manager/
├── backend/                    # 后端服务
│   ├── src/
│   │   ├── server.js          # 服务入口
│   │   ├── db/                # 数据库
│   │   │   └── index.js
│   │   ├── services/          # 业务服务
│   │   │   ├── certScanner.js    # 证书扫描
│   │   │   ├── certManager.js    # 证书管理
│   │   │   ├── renewalService.js # 续期服务
│   │   │   ├── workOrderService.js # 工单服务
│   │   │   ├── reportService.js  # 报表服务
│   │   │   ├── notificationService.js # 通知服务
│   │   │   └── scheduler.js      # 定时任务调度
│   │   └── routes/            # API路由
│   │       ├── certificates.js
│   │       ├── servers.js
│   │       ├── workorders.js
│   │       ├── renewals.js
│   │       ├── reports.js
│   │       └── notifications.js
│   ├── data/                  # 数据库文件
│   └── package.json
├── frontend/                   # 前端应用
│   ├── src/
│   │   ├── App.js             # 主应用
│   │   ├── index.js           # 入口
│   │   ├── api/               # API封装
│   │   └── pages/             # 页面组件
│   │       ├── Dashboard.js
│   │       ├── Certificates.js
│   │       ├── CertificateDetail.js
│   │       ├── WorkOrders.js
│   │       ├── Renewals.js
│   │       ├── Servers.js
│   │       └── Reports.js
│   ├── public/
│   └── package.json
└── start.bat                  # 启动脚本
```

## API 接口

### 证书相关
- `GET /api/certificates` - 获取证书列表
- `GET /api/certificates/:id` - 获取证书详情
- `POST /api/certificates/upload` - 上传证书
- `POST /api/certificates/request` - 申请证书
- `POST /api/certificates/scan` - 批量扫描
- `POST /api/certificates/:id/scan` - 单个证书扫描
- `POST /api/certificates/:id/deploy` - 部署证书
- `GET /api/certificates/:id/scan-history` - 扫描历史
- `GET /api/certificates/:id/deploy-history` - 部署历史

### 工单相关
- `GET /api/workorders` - 获取工单列表
- `GET /api/workorders/stats` - 工单统计
- `POST /api/workorders` - 创建工单
- `POST /api/workorders/:id/resolve` - 解决工单

### 续期相关
- `GET /api/renewals` - 获取续期任务
- `POST /api/renewals/check` - 执行续期检查
- `POST /api/renewals/:id/complete` - 完成续期任务

### 报表相关
- `GET /api/reports/daily` - 获取每日报告
- `POST /api/reports/generate/daily` - 生成每日报告
- `GET /api/reports/download/pdf` - 下载PDF报告
- `GET /api/reports/download/excel` - 下载Excel报表
- `GET /api/reports/operations` - 操作日志
- `GET /api/reports/operations/export` - 导出操作日志

### 其他
- `GET /api/dashboard` - 仪表盘数据
- `GET /api/health` - 健康检查

## 定时任务

系统默认启用以下定时任务（可在 `scheduler.js` 中配置）：

| 任务 | 时间 | 说明 |
|------|------|------|
| 每日证书扫描 | 每天 02:00 | 扫描所有证书状态 |
| 续期检查 | 每天 03:00 | 检查并生成续期任务 |
| 每日报告 | 每天 01:00 | 生成每日统计报告 |

## 初始数据

系统启动时会自动初始化以下测试数据：
- 4台服务器（生产、测试、开发环境）
- 5个示例证书（不同到期时间和重要级别）

## 注意事项

1. 本系统为演示版本，证书申请和部署功能为模拟实现
2. 生产环境中需要对接真实的CA机构API和服务器部署工具
3. 数据库使用SQLite，生产环境建议更换为MySQL/PostgreSQL
4. 通知功能目前为日志输出，生产环境需配置真实邮件/短信服务

## License

MIT
