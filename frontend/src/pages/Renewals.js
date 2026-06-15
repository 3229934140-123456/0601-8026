import React, { useState, useEffect } from 'react';
import { Table, Button, Space, Tag, message, Card, Row, Col, Statistic } from 'antd';
import {
  BellOutlined,
  CheckOutlined,
  WarningOutlined,
  ArrowUpOutlined,
  ReloadOutlined
} from '@ant-design/icons';
import { renewalApi } from '../api';
import dayjs from 'dayjs';

function Renewals() {
  const [loading, setLoading] = useState(false);
  const [tasks, setTasks] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');

  useEffect(() => {
    loadData();
  }, [statusFilter]);

  const loadData = async () => {
    setLoading(true);
    try {
      const result = await renewalApi.getList({ status: statusFilter });
      if (result.success) {
        setTasks(result.data || []);
      }
    } catch (err) {
      message.error('加载续期任务失败');
    } finally {
      setLoading(false);
    }
  };

  const handleCheck = async () => {
    try {
      const result = await renewalApi.check();
      message.success(`续期检查完成，新增 ${result.data?.newTasks || 0} 个任务`);
      loadData();
    } catch (err) {
      message.error('检查失败');
    }
  };

  const handleComplete = async (id) => {
    try {
      await renewalApi.complete(id);
      message.success('任务已完成');
      loadData();
    } catch (err) {
      message.error('操作失败');
    }
  };

  const getImportanceTag = (level) => {
    const map = {
      critical: { text: '关键', color: 'red' },
      high: { text: '高', color: 'orange' },
      normal: { text: '普通', color: 'blue' },
      low: { text: '低', color: 'default' }
    };
    const s = map[level] || { text: level, color: 'default' };
    return <Tag color={s.color}>{s.text}</Tag>;
  };

  const pendingCount = tasks.filter(t => t.status === 'pending').length;
  const escalatedCount = tasks.filter(t => t.escalated).length;

  const columns = [
    { title: '域名', dataIndex: 'domain', key: 'domain', width: 200 },
    {
      title: '触发天数',
      dataIndex: 'trigger_days',
      key: 'trigger_days',
      width: 100,
      render: d => <Tag color={d <= 1 ? 'red' : d <= 7 ? 'orange' : 'blue'}>{d}天前</Tag>
    },
    { title: '重要级别', dataIndex: 'importance', key: 'importance', width: 100, render: getImportanceTag },
    { title: '负责人', dataIndex: 'assignee', key: 'assignee', width: 120 },
    {
      title: '是否升级',
      dataIndex: 'escalated',
      key: 'escalated',
      width: 100,
      render: e => e ? <Tag color="red" icon={<ArrowUpOutlined />}>已升级</Tag> : <Tag color="green">正常</Tag>
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: s => s === 'pending' ? <Tag color="orange">待处理</Tag> : <Tag color="green">已完成</Tag>
    },
    {
      title: '创建时间',
      dataIndex: 'created_at',
      key: 'created_at',
      width: 180,
      render: t => dayjs(t).format('YYYY-MM-DD HH:mm:ss')
    },
    {
      title: '操作',
      key: 'actions',
      width: 120,
      render: (_, record) => (
        <Space size="small">
          {record.status === 'pending' && (
            <Button type="link" size="small" icon={<CheckOutlined />} onClick={() => handleComplete(record.id)}>
              完成
            </Button>
          )}
        </Space>
      )
    }
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
        <h2 style={{ margin: 0 }}>续期任务</h2>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={loadData}>刷新</Button>
          <Button type="primary" icon={<BellOutlined />} onClick={handleCheck}>立即检查</Button>
        </Space>
      </div>

      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={8}>
          <Card>
            <Statistic title="待处理任务" value={pendingCount} valueStyle={{ color: '#fa8c16' }} prefix={<WarningOutlined />} />
          </Card>
        </Col>
        <Col span={8}>
          <Card>
            <Statistic title="已升级通知" value={escalatedCount} valueStyle={{ color: '#f5222d' }} prefix={<ArrowUpOutlined />} />
          </Card>
        </Col>
        <Col span={8}>
          <Card>
            <Statistic title="任务总数" value={tasks.length} prefix={<BellOutlined />} />
          </Card>
        </Col>
      </Row>

      <Card style={{ marginBottom: 16 }}>
        <Space size="middle">
          <span>状态筛选:</span>
          <Button type={!statusFilter ? 'primary' : 'default'} onClick={() => setStatusFilter('')}>全部</Button>
          <Button type={statusFilter === 'pending' ? 'primary' : 'default'} onClick={() => setStatusFilter('pending')}>待处理</Button>
          <Button type={statusFilter === 'completed' ? 'primary' : 'default'} onClick={() => setStatusFilter('completed')}>已完成</Button>
        </Space>
      </Card>

      <Table
        rowKey="id"
        loading={loading}
        columns={columns}
        dataSource={tasks}
        pagination={{ pageSize: 20 }}
      />
    </div>
  );
}

export default Renewals;
