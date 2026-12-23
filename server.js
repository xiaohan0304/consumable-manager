// server.js —— 实训室耗材领用登记系统（后端）
// 作用：提供接口给网页调用，数据存在 Supabase 云端数据库里

const express = require('express');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

// ==================== 只改这里（两行） ====================
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://你的项目地址.supabase.co';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || '你的eyJ开头的anon key';
// ==========================================================

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const app = express();

app.use(express.json());
app.use(express.static(__dirname));

// ---------- 1. 查询库存 ----------
app.get('/api/inventory', async (req, res) => {
  const { data, error } = await supabase
    .from('inventory')
    .select('*')
    .order('id', { ascending: true });

  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// ---------- 2. 查询领用记录（可按状态筛选） ----------
app.get('/api/requisitions', async (req, res) => {
  const status = req.query.status;

  let query = supabase
    .from('requisitions')
    .select('*')
    .order('created_at', { ascending: false });

  if (status && status !== '全部') {
    query = query.eq('status', status);
  }

  const { data, error } = await query;
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// ---------- 3. 提交领用申请（先查库存，不够就不让提交） ----------
app.post('/api/requisitions', async (req, res) => {
  const { item_name, spec, quantity, applicant, purpose } = req.body;

  if (!item_name || !quantity || !applicant) {
    return res.status(400).json({ error: '物品名称、领用数量、领用人都必须填写' });
  }

  const qty = parseInt(quantity, 10);
  if (isNaN(qty) || qty <= 0) {
    return res.status(400).json({ error: '领用数量必须是大于 0 的整数' });
  }

  // 查这件物品的库存
  const { data: inv, error: invErr } = await supabase
    .from('inventory')
    .select('*')
    .eq('item_name', item_name)
    .maybeSingle();

  if (invErr) return res.status(500).json({ error: invErr.message });
  if (!inv) return res.status(400).json({ error: '库存表中没有该物品，请先联系管理员登记' });
  if (inv.stock < qty) {
    return res.status(400).json({ error: `库存不足，当前仅剩 ${inv.stock}` });
  }

  const { data, error } = await supabase
    .from('requisitions')
    .insert([{
      item_name,
      spec: spec || '无',
      quantity: qty,
      applicant,
      purpose: purpose || '无',
      status: '待发放'
    }])
    .select();

  if (error) return res.status(500).json({ error: error.message });
  res.json({ ok: true, data });
});

// ---------- 4. 修改状态（发放时扣减库存，撤销发放时退回库存） ----------
app.patch('/api/requisitions/:id', async (req, res) => {
  const id = req.params.id;
  const { status } = req.body;

  if (!['待发放', '已发放', '已驳回'].includes(status)) {
    return res.status(400).json({ error: '状态值不正确' });
  }

  // 先读出这条记录
  const { data: record, error: getErr } = await supabase
    .from('requisitions')
    .select('*')
    .eq('id', id)
    .single();

  if (getErr || !record) return res.status(404).json({ error: '记录不存在' });

  const wasGiven = record.status === '已发放';
  const willGive = status === '已发放';

  // 从「未发放」改成「已发放」：扣库存
  if (!wasGiven && willGive) {
    const { data: inv, error: invErr } = await supabase
      .from('inventory')
      .select('*')
      .eq('item_name', record.item_name)
      .maybeSingle();

    if (invErr) return res.status(500).json({ error: invErr.message });
    if (!inv) return res.status(400).json({ error: '库存表中找不到该物品' });
    if (inv.stock < record.quantity) {
      return res.status(400).json({ error: `库存不足，当前仅剩 ${inv.stock}，无法发放` });
    }

    const { error: updErr } = await supabase
      .from('inventory')
      .update({ stock: inv.stock - record.quantity })
      .eq('item_name', record.item_name);

    if (updErr) return res.status(500).json({ error: updErr.message });
  }

  // 从「已发放」改回其他状态：把库存退回去
  if (wasGiven && !willGive) {
    const { data: inv } = await supabase
      .from('inventory')
      .select('*')
      .eq('item_name', record.item_name)
      .maybeSingle();

    if (inv) {
      await supabase
        .from('inventory')
        .update({ stock: inv.stock + record.quantity })
        .eq('item_name', record.item_name);
    }
  }

  const { data, error } = await supabase
    .from('requisitions')
    .update({ status })
    .eq('id', id)
    .select();

  if (error) return res.status(500).json({ error: error.message });
  res.json({ ok: true, data });
});

// ---------- 5. 删除记录（已发放的删除时自动退回库存） ----------
app.delete('/api/requisitions/:id', async (req, res) => {
  const id = req.params.id;

  const { data: record } = await supabase
    .from('requisitions')
    .select('*')
    .eq('id', id)
    .single();

  if (!record) return res.status(404).json({ error: '记录不存在' });

  if (record.status === '已发放') {
    const { data: inv } = await supabase
      .from('inventory')
      .select('*')
      .eq('item_name', record.item_name)
      .maybeSingle();

    if (inv) {
      await supabase
        .from('inventory')
        .update({ stock: inv.stock + record.quantity })
        .eq('item_name', record.item_name);
    }
  }

  const { error } = await supabase.from('requisitions').delete().eq('id', id);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ ok: true });
});

// 本地运行时启动服务器；部署到 Vercel 时交给平台处理
const PORT = process.env.PORT || 3000;
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`服务已启动：http://localhost:${PORT}`);
  });
}

module.exports = app;
