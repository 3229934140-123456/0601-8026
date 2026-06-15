import React, { useState, useEffect } from 'react';
import { Row, Col, Card, Statistic, Progress, Table, Tag, Button, Space, message } from 'antd';
import {
  FileTextOutlined,
  WarningOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  ExclamationCircleOutlined,
  ReloadOutlined,
  ThunderboltOutlined
} from '@ant-design/icons';
import ReactECharts from 'echarts-for-react';
import { dashboardApi, certApi } from '../api';
import dayjs from 'dayjs';
import { useNavigate } from 'react-router-dom';

function Dashboard() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState(null);

  useEffect(() => {
    loadDashboard();
  }, []);

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const result = await dashboardApi.getData();
      if (result.success) {
        setData(result.data);
      }
    } catch (err) {
      message.error('加载仪表盘数据失败');
    } finally {
      setLoading(false);
    }
  };

  const handleScanAll = async () => {
    setLoading(true);
    try {
      await certApi.scanAll();
      message.success('扫描任务已启动');
      loadDashboard();
    } catch (err) {
      message.error('启动扫描失败');
    } finally {
      setLoading(false);
    }
  };

  const getExpiryChartOption = () => {
    if (!data?.expiryDistribution) return {};
    const colors = ['#f5222d', '#fa8c16', '#faad14', '#52c41a', '#1890ff', '#722ed1'];
    return {
      tooltip: { trigger: 'item', formatter: '{b}: {c}个 ({d}%)' },
      legend: { orient: 'vertical', right: 10, top: 'center' },
      series: [{
        type: 'pie',
        radius: ['40%', '70%'],
        center: ['40%', '50%'],
        avoidLabelOverlap: false,
        label: { show: false },
        data: data.expiryDistribution.map((item, index) => ({
          value: item.count,
          name: item.range,
          itemStyle: { color: colors[index % colors.length] }
        }))
      }]
    };
  };

  const getHealthTrendOption = () => {
    if (!data?.dailyReports) return {};
    const reports = [...data.dailyReports].reverse();
    return {
      tooltip: { trigger: 'axis' },
      xAxis: { type: 'category', data: reports.map(r => r.report_date?.slice(5) || '') },
      yAxis: { type: 'value', min: 0, max: 100 },
      series: [{
        name: '健康度',
        type: 'line',
        data: reports.map(r => r.health_score || 0),
        smooth: true,
        areaStyle: { opacity: 0.3 },
        lineStyle: { color: '#1677ff' },
        itemStyle: { color: '#1677ff' }
      }]
    };
  };

  const getStatusColor = (status) => {
    const colors = {
      valid: 'green',
      expiring_soon: 'orange',
      expired: 'red',
      invalid: 'default'
    };
    return colors[status] || 'default';
  };

  const getRiskColor = (level) => {
    const colors = { high: 'red', medium: 'orange', low: 'blue' };
    return colors[level] || 'default';
  };

  const statCardStyle = { textAlign: 'center' };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
        <h2 style={{ margin: 0 }}>总览仪表盘</h2>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={loadDashboard} loading={loading}>刷新</Button>
          <Button type="primary" icon={<FileTextOutlined />} onClick={handleScanAll}>立即扫描</Button>
        </Space>
      </div>

      <Row gutter={[16, 16]}>
        <Col span={6}>
          <Card style={statCardStyle}>
            <div className="health-score" style={{ color: data?.certStats?.healthScore >= 80 ? '#52c41a' : (data?.certStats?.healthScore >= 50 ? '#fa8c16' : '#f5222d') }}>
              {data?.certStats?.healthScore || 0}
            </div>
            <div style={{ color: '#666', marginTop: 8 }}>健康度评分</div>
            <Progress percent={data?.certStats?.healthScore || 0} showInfo={false} status={data?.certStats?.healthScore >= 80 ? 'success' : (data?.certStats?.healthScore >= 50 ? 'normal' : 'exception')} />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="证书总数"
              value={data?.certStats?.total || 0}
              prefix={<FileTextOutlined />}
              valueStyle={{ color: '#1677ff' }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="有效证书"
              value={data?.certStats?.valid || 0}
              prefix={<CheckCircleOutlined />}
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="即将到期(30天内)"
              value={data?.certStats?.expiring_30d || 0}
              prefix={<ClockCircleOutlined />}
              valueStyle={{ color: '#fa8c16' }}
            />
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col span={6}>
          <Card>
            <Statistic
              title="已过期"
              value={data?.certStats?.expired || 0}
              prefix={<ExclamationCircleOutlined />}
              valueStyle={{ color: '#f5222d' }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="待处理工单"
              value={data?.workOrderStats?.pending || 0}
              prefix={<WarningOutlined />}
              valueStyle={{ color: '#fa8c16' }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="高风险证书"
              value={data?.riskStats?.low_security || 0}
              prefix={<ExclamationCircleOutlined />}
              valueStyle={{ color: '#f5222d' }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="部署成功率"
              value={data?.deployStats?.success_rate || 0}
              suffix="%"
              prefix={<CheckCircleOutlined />}
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col span={12}>
          <Card title="到期时间分布">
            <div className="chart-container">
              <ReactECharts option={getExpiryChartOption()} style={{ height: 300 }} />
            </div>
          </Card>
        </Col>
        <Col span={12}>
          <Card title="健康度趋势 (近14天)">
            <div className="chart-container">
              <ReactECharts option={getHealthTrendOption()} style={{ height: 300 }} />
            </div>
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col span={12}>
          <Card 
            title="待处理续期任务" 
            extra={<Button type="link" onClick={() => navigate('/renewals')}>查看全部</Button>}
          >
            <Table
              size="small"
              dataSource={data?.renewalTasks || []}
              rowKey="id"
              pagination={false}
              columns={[
                { title: '域名', dataIndex: 'domain', key: 'domain' },
                { title: '触发天数', dataIndex: 'trigger_days', key: 'trigger_days', width: 80, render: d => <Tag color="orange">{d}天</Tag> },
                { title: '负责人', dataIndex: 'assignee', key: 'assignee', width: 100 },
                { 
                  title: '状态', 
                  dataIndex: 'status', 
                  key: 'status', 
                  width: 80,
                  render: s => s === 'pending' ? <Tag color="orange">待处理</Tag> : <Tag color="green">已完成</Tag>
                }
              ]}
            />
          </Card>
        </Col>
        <Col span={12}>
          <Card 
            title="高风险工单" 
            extra={<Button type="link" onClick={() => navigate('/workorders')}>查看全部</Button>}
          >
            <Table
              size="small"
              dataSource={[]}
              rowKey="id"
              pagination={false}
              columns={[
                { title: '标题', dataIndex: 'title', key: 'title' },
                { title: '风险等级', dataIndex: 'risk_level', key: 'risk_level', width: 80, render: r => <Tag color={getRiskColor(r)}>{r === 'high' ? '高' : r === 'medium' ? '中' : '低'}</Tag> },
                { title: '负责人', dataIndex: 'assignee', key: 'assignee', width: 100 },
                { title: '状态', dataIndex: 'status', key: 'status', width: 80, render: s => s === 'pending' ? <Tag color="orange">待处理</Tag> : <Tag color="green">已处理</Tag> }
              ]}
            />
          </Card>
        </Col>
      </Row>
    </div>
  );
}

export default Dashboard;
