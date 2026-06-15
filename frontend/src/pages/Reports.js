import React, { useState, useEffect } from 'react';
import {
  Card,
  Button,
  Space,
  Table,
  DatePicker,
  Select,
  Input,
  Row,
  Col,
  Statistic,
  Progress,
  Tag,
  Tabs,
  message
} from 'antd';
import {
  DownloadOutlined,
  FileExcelOutlined,
  FilePdfOutlined,
  ReloadOutlined,
  BarChartOutlined,
  SearchOutlined
} from '@ant-design/icons';
import { reportApi, certApi } from '../api';
import dayjs from 'dayjs';
import ReactECharts from 'echarts-for-react';

const { RangePicker } = DatePicker;
const { Option } = Select;
const { TabPane } = Tabs;

function Reports() {
  const [dailyReports, setDailyReports] = useState([]);
  const [operations, setOperations] = useState([]);
  const [expiryDist, setExpiryDist] = useState([]);
  const [certStats, setCertStats] = useState(null);
  const [loading, setLoading] = useState(false);
  const [opFilters, setOpFilters] = useState({
    operationType: '',
    targetType: '',
    startDate: '',
    endDate: '',
    operator: ''
  });

  useEffect(() => {
    loadReportData();
    loadOperations();
  }, []);

  useEffect(() => {
    loadOperations();
  }, [opFilters]);

  const loadReportData = async () => {
    setLoading(true);
    try {
      const [reportsResult, statsResult] = await Promise.all([
        reportApi.getDailyReports(30),
        certApi.getStats()
      ]);
      
      if (reportsResult.success) setDailyReports(reportsResult.data || []);
      if (statsResult.success) {
        setCertStats(statsResult.data);
        const dist = await reportApi.getOperationLogs({ limit: 1 }).catch(() => {});
      }

      const certStats2 = await certApi.getStats();
      const riskStats = await reportApi.getOperationLogs({ limit: 1 }).catch(() => {});
      
    } catch (err) {
      console.error('加载报表数据失败:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadOperations = async () => {
    try {
      const result = await reportApi.getOperations({
        ...opFilters,
        limit: 100
      });
      if (result.success) {
        setOperations(result.data || []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleGenerateDaily = async () => {
    try {
      await reportApi.generateDaily();
      message.success('每日报告生成成功');
      loadReportData();
    } catch (err) {
      message.error('生成失败');
    }
  };

  const handleExportOps = () => {
    const params = {
      ...opFilters,
      limit: 1000
    };
    const query = new URLSearchParams(params).toString();
    window.open(`/api/reports/operations/export?${query}`, '_blank');
  };

  const getHealthTrendOption = () => {
    const reports = [...dailyReports].reverse();
    return {
      tooltip: { trigger: 'axis' },
      legend: { data: ['健康度', '部署成功率'] },
      xAxis: { type: 'category', data: reports.map(r => r.report_date?.slice(5) || '') },
      yAxis: { type: 'value', min: 0, max: 100 },
      series: [
        {
          name: '健康度',
          type: 'line',
          data: reports.map(r => r.health_score || 0),
          smooth: true,
          areaStyle: { opacity: 0.3 },
          lineStyle: { color: '#1677ff' },
          itemStyle: { color: '#1677ff' }
        },
        {
          name: '部署成功率',
          type: 'line',
          data: reports.map(r => r.deploy_success_rate || 100),
          smooth: true,
          lineStyle: { color: '#52c41a' },
          itemStyle: { color: '#52c41a' }
        }
      ]
    };
  };

  const getExpiryPieOption = () => {
    if (!expiryDist || expiryDist.length === 0) {
      return {
        tooltip: {},
        series: [{ type: 'pie', data: [] }]
      };
    }
    const colors = ['#f5222d', '#fa8c16', '#faad14', '#52c41a', '#1890ff', '#722ed1'];
    return {
      tooltip: { trigger: 'item', formatter: '{b}: {c}个 ({d}%)' },
      legend: { bottom: 0 },
      series: [{
        type: 'pie',
        radius: ['40%', '70%'],
        center: ['50%', '45%'],
        label: { show: true, formatter: '{b}\n{c}个' },
        data: expiryDist.map((item, index) => ({
          value: item.count,
          name: item.range,
          itemStyle: { color: colors[index % colors.length] }
        }))
      }]
    };
  };

  const reportColumns = [
    { title: '报告日期', dataIndex: 'report_date', key: 'report_date', width: 120 },
    { title: '证书总数', dataIndex: 'total_certs', key: 'total_certs', width: 100 },
    { title: '有效证书', dataIndex: 'valid_certs', key: 'valid_certs', width: 100 },
    { title: '30天内到期', dataIndex: 'expiring_30d', key: 'expiring_30d', width: 100 },
    { title: '7天内到期', dataIndex: 'expiring_7d', key: 'expiring_7d', width: 100 },
    { title: '1天内到期', dataIndex: 'expiring_1d', key: 'expiring_1d', width: 100 },
    {
      title: '健康度',
      dataIndex: 'health_score',
      key: 'health_score',
      width: 120,
      render: score => (
        <span style={{ color: score >= 80 ? '#52c41a' : score >= 50 ? '#fa8c16' : '#f5222d', fontWeight: 'bold' }}>
          {score || 0}
        </span>
      )
    },
    { title: '部署成功率', dataIndex: 'deploy_success_rate', key: 'deploy_success_rate', width: 120, render: r => `${r || 0}%` },
    { title: '高风险', dataIndex: 'high_risk_count', key: 'high_risk_count', width: 80 },
    { title: '中风险', dataIndex: 'medium_risk_count', key: 'medium_risk_count', width: 80 }
  ];

  const opColumns = [
    { title: 'ID', dataIndex: 'id', key: 'id', width: 60 },
    { title: '操作类型', dataIndex: 'operation_type', key: 'operation_type', width: 120 },
    { title: '目标类型', dataIndex: 'target_type', key: 'target_type', width: 100 },
    { title: '目标ID', dataIndex: 'target_id', key: 'target_id', width: 80 },
    { title: '操作人', dataIndex: 'operator', key: 'operator', width: 120 },
    { title: '详情', dataIndex: 'details', key: 'details' },
    { title: 'IP地址', dataIndex: 'ip_address', key: 'ip_address', width: 120 },
    {
      title: '操作时间',
      dataIndex: 'created_at',
      key: 'created_at',
      width: 180,
      render: t => dayjs(t).format('YYYY-MM-DD HH:mm:ss')
    }
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
        <h2 style={{ margin: 0 }}>报表中心</h2>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={loadReportData}>刷新</Button>
          <Button icon={<FilePdfOutlined />} onClick={() => window.open('/api/reports/download/pdf', '_blank')}>
            下载PDF报告
          </Button>
          <Button icon={<FileExcelOutlined />} onClick={() => window.open('/api/reports/download/excel', '_blank')}>
            导出Excel
          </Button>
          <Button type="primary" icon={<BarChartOutlined />} onClick={handleGenerateDaily}>
            生成每日报告
          </Button>
        </Space>
      </div>

      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={6}>
          <Card style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 36, fontWeight: 'bold', color: certStats?.healthScore >= 80 ? '#52c41a' : (certStats?.healthScore >= 50 ? '#fa8c16' : '#f5222d') }}>
              {certStats?.healthScore || 0}
            </div>
            <div style={{ color: '#666', marginTop: 8 }}>当前健康度</div>
            <Progress percent={certStats?.healthScore || 0} showInfo={false} status={certStats?.healthScore >= 80 ? 'success' : (certStats?.healthScore >= 50 ? 'normal' : 'exception')} />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic title="证书总数" value={certStats?.total || 0} />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic title="有效证书" value={certStats?.valid || 0} valueStyle={{ color: '#52c41a' }} />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic title="即将到期(30天)" value={certStats?.expiring_30d || 0} valueStyle={{ color: '#fa8c16' }} />
          </Card>
        </Col>
      </Row>

      <Card title="健康度趋势 (近30天)" style={{ marginBottom: 16 }}>
        <div style={{ height: 300 }}>
          <ReactECharts option={getHealthTrendOption()} style={{ height: 280 }} />
        </div>
      </Card>

      <Tabs defaultActiveKey="daily">
        <TabPane tab="每日报告" key="daily">
          <Table
            size="small"
            dataSource={dailyReports}
            columns={reportColumns}
            rowKey="id"
            pagination={{ pageSize: 15 }}
            loading={loading}
          />
        </TabPane>

        <TabPane tab="操作日志" key="operations">
          <Card style={{ marginBottom: 16 }}>
            <Space wrap size="middle">
              <Select
                placeholder="操作类型"
                style={{ width: 150 }}
                value={opFilters.operationType || undefined}
                onChange={val => setOpFilters({ ...opFilters, operationType: val || '' })}
                allowClear
              >
                <Option value="upload">上传</Option>
                <Option value="request">申请</Option>
                <Option value="deploy">部署</Option>
                <Option value="scan">扫描</Option>
                <Option value="create">创建</Option>
                <Option value="update">更新</Option>
              </Select>
              <Select
                placeholder="目标类型"
                style={{ width: 150 }}
                value={opFilters.targetType || undefined}
                onChange={val => setOpFilters({ ...opFilters, targetType: val || '' })}
                allowClear
              >
                <Option value="certificate">证书</Option>
                <Option value="workorder">工单</Option>
                <Option value="server">服务器</Option>
              </Select>
              <Input
                placeholder="操作人"
                prefix={<SearchOutlined />}
                style={{ width: 150 }}
                value={opFilters.operator}
                onChange={e => setOpFilters({ ...opFilters, operator: e.target.value })}
                allowClear
              />
              <RangePicker
                onChange={(dates) => {
                  if (dates && dates.length === 2) {
                    setOpFilters({
                      ...opFilters,
                      startDate: dates[0].format('YYYY-MM-DD'),
                      endDate: dates[1].format('YYYY-MM-DD')
                    });
                  } else {
                    setOpFilters({ ...opFilters, startDate: '', endDate: '' });
                  }
                }}
              />
              <Button icon={<DownloadOutlined />} onClick={handleExportOps}>批量导出</Button>
            </Space>
          </Card>

          <Table
            size="small"
            dataSource={operations}
            columns={opColumns}
            rowKey="id"
            pagination={{ pageSize: 20 }}
          />
        </TabPane>
      </Tabs>
    </div>
  );
}

export default Reports;
