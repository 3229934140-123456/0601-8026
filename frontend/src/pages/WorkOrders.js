import React, { useState, useEffect } from 'react';
import {
  Table,
  Button,
  Space,
  Tag,
  Modal,
  Form,
  Input,
  Select,
  message,
  Card,
  Row,
  Col,
  Statistic
} from 'antd';
import {
  PlusOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  WarningOutlined,
  ExclamationCircleOutlined
} from '@ant-design/icons';
import { workOrderApi, certApi } from '../api';
import dayjs from 'dayjs';

const { Option } = Select;
const { TextArea } = Input;

function WorkOrders() {
  const [loading, setLoading] = useState(false);
  const [orders, setOrders] = useState([]);
  const [stats, setStats] = useState(null);
  const [certs, setCerts] = useState([]);
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [detailModalVisible, setDetailModalVisible] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [riskFilter, setRiskFilter] = useState('');
  const [form] = Form.useForm();

  useEffect(() => {
    loadData();
    loadCerts();
  }, [statusFilter, riskFilter]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [listResult, statsResult] = await Promise.all([
        workOrderApi.getList({ status: statusFilter, riskLevel: riskFilter }),
        workOrderApi.getStats()
      ]);
      
      if (listResult.success) setOrders(listResult.data || []);
      if (statsResult.success) setStats(statsResult.data);
    } catch (err) {
      message.error('加载工单列表失败');
    } finally {
      setLoading(false);
    }
  };

  const loadCerts = async () => {
    try {
      const result = await certApi.getList({ limit: 100 });
      if (result.success) setCerts(result.data || []);
    } catch (err) {
      console.error(err);
    }
  };

  const handleCreate = async (values) => {
    try {
      await workOrderApi.create({
        certId: values.certId,
        type: values.type,
        riskLevel: values.riskLevel,
        title: values.title,
        description: values.description,
        assignee: values.assignee,
        priority: values.priority
      });
      message.success('工单创建成功');
      setCreateModalVisible(false);
      form.resetFields();
      loadData();
    } catch (err) {
      message.error('创建失败');
    }
  };

  const handleResolve = async (id) => {
    try {
      await workOrderApi.resolve(id);
      message.success('工单已解决');
      loadData();
    } catch (err) {
      message.error('操作失败');
    }
  };

  const getRiskColor = (level) => {
    const map = { high: 'red', medium: 'orange', low: 'blue' };
    return map[level] || 'default';
  };

  const getRiskText = (level) => {
    const map = { high: '高', medium: '中', low: '低' };
    return map[level] || level;
  };

  const getStatusColor = (status) => {
    const map = {
      pending: 'orange',
      in_progress: 'blue',
      resolved: 'green',
      closed: 'default'
    };
    return map[status] || 'default';
  };

  const getStatusText = (status) => {
    const map = {
      pending: '待处理',
      in_progress: '处理中',
      resolved: '已解决',
      closed: '已关闭'
    };
    return map[status] || status;
  };

  const columns = [
    {
      title: '标题',
      dataIndex: 'title',
      key: 'title',
      render: (text, record) => (
        <a onClick={() => { setSelectedOrder(record); setDetailModalVisible(true); }}>{text}</a>
      )
    },
    { title: '类型', dataIndex: 'type', key: 'type', width: 80, render: t => t === 'risk' ? '风险' : '其他' },
    {
      title: '风险等级',
      dataIndex: 'risk_level',
      key: 'risk_level',
      width: 100,
      render: r => <Tag color={getRiskColor(r)}>{getRiskText(r)}</Tag>
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: s => <Tag color={getStatusColor(s)}>{getStatusText(s)}</Tag>
    },
    { title: '相关域名', dataIndex: 'domain', key: 'domain', width: 180 },
    { title: '负责人', dataIndex: 'assignee', key: 'assignee', width: 100 },
    {
      title: '截止日期',
      dataIndex: 'due_date',
      key: 'due_date',
      width: 180,
      render: d => d ? dayjs(d).format('YYYY-MM-DD HH:mm') : '-'
    },
    {
      title: '创建时间',
      dataIndex: 'created_at',
      key: 'created_at',
      width: 180,
      render: t => dayjs(t).format('YYYY-MM-DD HH:mm')
    },
    {
      title: '操作',
      key: 'actions',
      width: 150,
      render: (_, record) => (
        <Space size="small">
          {record.status !== 'resolved' && (
            <Button type="link" size="small" onClick={() => handleResolve(record.id)}>
              标记解决
            </Button>
          )}
        </Space>
      )
    }
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
        <h2 style={{ margin: 0 }}>工单管理</h2>
        <Space>
          <Button onClick={loadData}>刷新</Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreateModalVisible(true)}>
            创建工单
          </Button>
        </Space>
      </div>

      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={6}>
          <Card>
            <Statistic title="工单总数" value={stats?.total || 0} prefix={<WarningOutlined />} />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic title="待处理" value={stats?.pending || 0} valueStyle={{ color: '#fa8c16' }} prefix={<ClockCircleOutlined />} />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic title="高风险" value={stats?.high_risk || 0} valueStyle={{ color: '#f5222d' }} prefix={<ExclamationCircleOutlined />} />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic title="已解决" value={stats?.resolved || 0} valueStyle={{ color: '#52c41a' }} prefix={<CheckCircleOutlined />} />
          </Card>
        </Col>
      </Row>

      <Card style={{ marginBottom: 16 }}>
        <Space size="middle">
          <Select
            placeholder="状态筛选"
            style={{ width: 150 }}
            value={statusFilter || undefined}
            onChange={val => setStatusFilter(val || '')}
            allowClear
          >
            <Option value="pending">待处理</Option>
            <Option value="in_progress">处理中</Option>
            <Option value="resolved">已解决</Option>
          </Select>
          <Select
            placeholder="风险等级"
            style={{ width: 150 }}
            value={riskFilter || undefined}
            onChange={val => setRiskFilter(val || '')}
            allowClear
          >
            <Option value="high">高风险</Option>
            <Option value="medium">中风险</Option>
            <Option value="low">低风险</Option>
          </Select>
        </Space>
      </Card>

      <Table
        rowKey="id"
        loading={loading}
        columns={columns}
        dataSource={orders}
        pagination={{ pageSize: 20 }}
      />

      <Modal
        title="创建工单"
        open={createModalVisible}
        onCancel={() => setCreateModalVisible(false)}
        footer={null}
        width={600}
      >
        <Form form={form} layout="vertical" onFinish={handleCreate}>
          <Form.Item name="certId" label="关联证书" rules={[{ required: true }]}>
            <Select placeholder="选择证书" showSearch optionFilterProp="children">
              {certs.map(c => (
                <Option key={c.id} value={c.id}>{c.domain}</Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item name="title" label="标题" rules={[{ required: true }]}>
            <Input placeholder="工单标题" />
          </Form.Item>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="type" label="类型" rules={[{ required: true }]}>
                <Select defaultValue="risk">
                  <Option value="risk">风险</Option>
                  <Option value="maintenance">维护</Option>
                  <Option value="other">其他</Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="riskLevel" label="风险等级" rules={[{ required: true }]}>
                <Select defaultValue="medium">
                  <Option value="high">高</Option>
                  <Option value="medium">中</Option>
                  <Option value="low">低</Option>
                </Select>
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="description" label="描述">
            <TextArea rows={4} placeholder="详细描述" />
          </Form.Item>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="assignee" label="负责人">
                <Input placeholder="负责人姓名" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="priority" label="优先级">
                <Select defaultValue="medium">
                  <Option value="high">高</Option>
                  <Option value="medium">中</Option>
                  <Option value="low">低</Option>
                </Select>
              </Form.Item>
            </Col>
          </Row>
          <Form.Item>
            <Button type="primary" htmlType="submit" style={{ width: '100%' }}>创建</Button>
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="工单详情"
        open={detailModalVisible}
        onCancel={() => setDetailModalVisible(false)}
        footer={[
          <Button key="close" onClick={() => setDetailModalVisible(false)}>关闭</Button>,
          selectedOrder?.status !== 'resolved' && (
            <Button key="resolve" type="primary" onClick={() => { handleResolve(selectedOrder.id); setDetailModalVisible(false); }}>
              标记解决
            </Button>
          )
        ]}
        width={600}
      >
        {selectedOrder && (
          <div>
            <h3>{selectedOrder.title}</h3>
            <Space style={{ marginBottom: 16 }}>
              <Tag color={getRiskColor(selectedOrder.risk_level)}>风险: {getRiskText(selectedOrder.risk_level)}</Tag>
              <Tag color={getStatusColor(selectedOrder.status)}>状态: {getStatusText(selectedOrder.status)}</Tag>
              <Tag>优先级: {selectedOrder.priority}</Tag>
            </Space>
            <p><strong>相关域名:</strong> {selectedOrder.domain || '-'}</p>
            <p><strong>负责人:</strong> {selectedOrder.assignee || '-'}</p>
            <p><strong>创建时间:</strong> {dayjs(selectedOrder.created_at).format('YYYY-MM-DD HH:mm:ss')}</p>
            <p><strong>截止日期:</strong> {selectedOrder.due_date ? dayjs(selectedOrder.due_date).format('YYYY-MM-DD HH:mm:ss') : '-'}</p>
            <p><strong>描述:</strong></p>
            <p style={{ background: '#f5f5f5', padding: 12, borderRadius: 4 }}>
              {selectedOrder.description || '无'}
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
}

export default WorkOrders;
