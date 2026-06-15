import React, { useState, useEffect } from 'react';
import { Table, Button, Space, Tag, message, Card, Modal, Form, Input, Select } from 'antd';
import { PlusOutlined, DatabaseOutlined, ReloadOutlined } from '@ant-design/icons';
import { serverApi, certApi } from '../api';

const { Option } = Select;

function Servers() {
  const [loading, setLoading] = useState(false);
  const [servers, setServers] = useState([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [form] = Form.useForm();

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const result = await serverApi.getList();
      if (result.success) {
        setServers(result.data || []);
      }
    } catch (err) {
      message.error('加载服务器列表失败');
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async (values) => {
    try {
      await serverApi.create(values);
      message.success('服务器添加成功');
      setModalVisible(false);
      form.resetFields();
      loadData();
    } catch (err) {
      message.error('添加失败');
    }
  };

  const getEnvColor = (env) => {
    const map = {
      production: 'red',
      testing: 'orange',
      development: 'blue',
      staging: 'purple'
    };
    return map[env] || 'default';
  };

  const getEnvText = (env) => {
    const map = {
      production: '生产',
      testing: '测试',
      development: '开发',
      staging: '预发布'
    };
    return map[env] || env;
  };

  const columns = [
    { title: '服务器名称', dataIndex: 'name', key: 'name', width: 200 },
    { title: 'IP地址', dataIndex: 'ip_address', key: 'ip_address', width: 150 },
    { title: '端口', dataIndex: 'port', key: 'port', width: 80 },
    {
      title: '环境',
      dataIndex: 'environment',
      key: 'environment',
      width: 100,
      render: e => <Tag color={getEnvColor(e)}>{getEnvText(e)}</Tag>
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: s => s === 'active' ? <Tag color="green">运行中</Tag> : <Tag color="default">停用</Tag>
    },
    {
      title: '创建时间',
      dataIndex: 'created_at',
      key: 'created_at',
      width: 180,
      render: t => new Date(t).toLocaleString()
    }
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
        <h2 style={{ margin: 0 }}>服务器管理</h2>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={loadData}>刷新</Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setModalVisible(true)}>
            添加服务器
          </Button>
        </Space>
      </div>

      <Card>
        <Table
          rowKey="id"
          loading={loading}
          columns={columns}
          dataSource={servers}
          pagination={{ pageSize: 20 }}
        />
      </Card>

      <Modal
        title="添加服务器"
        open={modalVisible}
        onCancel={() => setModalVisible(false)}
        footer={null}
      >
        <Form form={form} layout="vertical" onFinish={handleCreate}>
          <Form.Item name="name" label="服务器名称" rules={[{ required: true, message: '请输入名称' }]}>
            <Input placeholder="例如: 生产服务器-01" />
          </Form.Item>
          <Form.Item name="ip_address" label="IP地址" rules={[{ required: true, message: '请输入IP地址' }]}>
            <Input placeholder="例如: 192.168.1.10" />
          </Form.Item>
          <Form.Item name="port" label="端口" initialValue={443}>
            <Input type="number" />
          </Form.Item>
          <Form.Item name="environment" label="环境" initialValue="production">
            <Select>
              <Option value="production">生产环境</Option>
              <Option value="testing">测试环境</Option>
              <Option value="staging">预发布环境</Option>
              <Option value="development">开发环境</Option>
            </Select>
          </Form.Item>
          <Form.Item>
            <Button type="primary" htmlType="submit" style={{ width: '100%' }}>添加</Button>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}

export default Servers;
