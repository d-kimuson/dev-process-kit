/**
 * Sample diagrams for the boards whose routers are scored next to the ER
 * diagram: a BPMN process across pools and lanes, a state machine with authored
 * positions, an architecture map with boundary frames, and a tree diagram in
 * both directions with cross links.
 *
 * They are small on purpose: the ratchet is about a router's own quality, and a
 * corpus this size still exercises a gateway fan-out, a backward flow, a
 * self transition and a link that has to go around a card. Labels are not among
 * what they cover: the bench routes the map without the relane a label would
 * ask for (see `../boards.ts`).
 */

export type BoardFixture = {
  readonly name: string;
  readonly board: 'bpmn' | 'state-diagram' | 'architecture-map' | 'tree-diagram';
  readonly input: unknown;
};

const orderProcess = {
  pools: [
    { id: 'customer', name: '顧客' },
    {
      id: 'shop',
      name: 'EC サイト',
      lanes: [
        { id: 'cs', name: '受注' },
        { id: 'wh', name: '倉庫' },
        { id: 'fin', name: '経理' },
      ],
    },
  ],
  nodes: [
    { id: 'start', kind: 'event', event: 'start', trigger: 'message', lane: 'cs', name: '注文受信' },
    { id: 'check', kind: 'task', task: 'service', lane: 'cs', name: '在庫を確認' },
    { id: 'gw', kind: 'gateway', lane: 'cs', name: '在庫あり?' },
    { id: 'reserve', kind: 'task', task: 'service', lane: 'wh', name: '引き当て' },
    { id: 'pay', kind: 'gateway', lane: 'cs', name: '決済できた?' },
    { id: 'ship', kind: 'task', task: 'user', lane: 'wh', name: '出荷' },
    { id: 'invoice', kind: 'task', task: 'send', lane: 'fin', name: '請求書を送る' },
    { id: 'done', kind: 'event', event: 'end', lane: 'wh', name: '完了' },
    { id: 'sorry', kind: 'task', task: 'send', lane: 'cs', name: '欠品を連絡' },
    { id: 'note', kind: 'annotation', text: '在庫は 5 分ごとに同期' },
  ],
  flows: [
    { id: 'f1', from: 'start', to: 'check' },
    { id: 'f2', from: 'check', to: 'gw' },
    { id: 'f3', from: 'gw', to: 'reserve', condition: '在庫あり' },
    { id: 'f4', from: 'gw', to: 'sorry', default: true, name: 'それ以外' },
    { id: 'f5', from: 'reserve', to: 'pay' },
    { id: 'f6', from: 'pay', to: 'ship', condition: '承認' },
    { id: 'f7', from: 'pay', to: 'invoice', default: true, name: '督促' },
    { id: 'f8', from: 'ship', to: 'done' },
    { id: 'f9', from: 'invoice', to: 'done' },
    { id: 'f10', from: 'sorry', to: 'check', name: '再確認' },
    { id: 'm1', kind: 'message', from: 'customer', to: 'start', name: '注文' },
    { id: 'm2', kind: 'message', from: 'sorry', to: 'customer', name: '欠品通知' },
    { id: 'm3', kind: 'message', from: 'done', to: 'customer', name: '完了通知' },
    { id: 'a1', kind: 'association', from: 'note', to: 'check' },
  ],
};

const retryProcess = {
  pools: [
    { id: 'client', name: 'Client' },
    { id: 'worker', name: 'Worker', lanes: [{ id: 'run', name: 'Run' }] },
  ],
  nodes: [
    { id: 'queue', kind: 'task', task: 'send', lane: 'run', name: '受け取る' },
    { id: 'judge', kind: 'gateway', lane: 'run', name: '成功?' },
    { id: 'work', kind: 'task', task: 'service', lane: 'run', name: '処理する' },
    { id: 'again', kind: 'task', task: 'user', lane: 'run', name: '再投入' },
    { id: 'end', kind: 'event', event: 'end', lane: 'run', name: '完了' },
  ],
  flows: [
    { id: 's1', from: 'queue', to: 'judge' },
    { id: 's2', from: 'judge', to: 'work', condition: 'はい' },
    { id: 's3', from: 'work', to: 'end' },
    { id: 's4', from: 'judge', to: 'again', default: true, name: 'いいえ' },
    { id: 's5', from: 'again', to: 'queue', name: '戻す' },
    { id: 'm1', kind: 'message', from: 'client', to: 'queue', name: '依頼' },
    { id: 'm2', kind: 'message', from: 'end', to: 'client', name: '結果' },
  ],
};

const checkoutStates = {
  states: [
    { id: 'idle', name: 'Idle', position: { x: 72, y: 72 } },
    { id: 'validating', name: 'Validating', position: { x: 420, y: 72 } },
    { id: 'reserved', name: 'Reserved', position: { x: 768, y: 72 } },
    { id: 'paying', name: 'Paying', position: { x: 420, y: 260 } },
    { id: 'shipped', name: 'Shipped', position: { x: 768, y: 260 } },
    { id: 'failed', name: 'Failed', position: { x: 72, y: 260 } },
    { id: 'retrying', name: 'Retrying', position: { x: 72, y: 448 } },
    { id: 'cancelled', name: 'Cancelled', position: { x: 768, y: 448 } },
    { id: 'done', name: 'Done', position: { x: 1116, y: 72 } },
  ],
  transitions: [
    { id: 't1', from: 'idle', to: 'validating', title: '送信する' },
    { id: 't2', from: 'validating', to: 'reserved', title: '在庫あり' },
    { id: 't3', from: 'validating', to: 'failed', title: '在庫なし' },
    { id: 't4', from: 'failed', to: 'idle', title: 'やり直す' },
    { id: 't5', from: 'reserved', to: 'paying', title: '支払う' },
    { id: 't6', from: 'paying', to: 'shipped', title: '決済できた' },
    { id: 't7', from: 'paying', to: 'failed', title: '決済できない' },
    { id: 't8', from: 'paying', to: 'paying', title: '再試行' },
    { id: 't9', from: 'shipped', to: 'done', title: '届いた' },
    { id: 't10', from: 'shipped', to: 'reserved', title: '返品' },
    { id: 't11', from: 'reserved', to: 'cancelled', title: '取り消す' },
    { id: 't12', from: 'cancelled', to: 'retrying', title: '再開' },
    { id: 't13', from: 'retrying', to: 'idle', title: '最初から' },
  ],
};

const checkoutMap = {
  boundaries: [
    { id: 'client', label: 'CLIENT' },
    { id: 'core', label: 'CHECKOUT CORE' },
    { id: 'external', label: 'EXTERNAL', kind: 'external' },
  ],
  services: [
    { id: 'browser', name: 'ブラウザ', boundary: 'client', position: { x: 0, y: 0 } },
    { id: 'mobile', name: 'Mobile', boundary: 'client', position: { x: 0, y: 220 } },
    { id: 'gateway', name: 'Gateway', boundary: 'core', position: { x: 300, y: 0 } },
    { id: 'orders', name: 'Order service', boundary: 'core', position: { x: 300, y: 220 } },
    { id: 'billing', name: 'Billing', boundary: 'core', position: { x: 300, y: 440 } },
    { id: 'queue', name: 'Queue', boundary: 'core', position: { x: 620, y: 0 } },
    { id: 'database', name: 'Database', boundary: 'core', position: { x: 620, y: 220 }, symbol: 'DB' },
    { id: 'payment', name: 'Payment', boundary: 'external', position: { x: 940, y: 0 } },
    { id: 'mail', name: 'Mail', boundary: 'external', position: { x: 940, y: 220 }, symbol: 'SES' },
    { id: 'search', name: 'Search', boundary: 'external', position: { x: 940, y: 440 } },
  ],
  links: [
    { id: 'browser-gateway', from: 'browser', to: 'gateway', label: '注文確定' },
    { id: 'mobile-gateway', from: 'mobile', to: 'gateway', label: '照会' },
    { id: 'browser-mobile', from: 'browser', to: 'mobile' },
    { id: 'gateway-orders', from: 'gateway', to: 'orders' },
    { id: 'gateway-queue', from: 'gateway', to: 'queue', label: 'イベント' },
    { id: 'orders-database', from: 'orders', to: 'database' },
    { id: 'orders-billing', from: 'orders', to: 'billing', label: '請求' },
    { id: 'billing-payment', from: 'billing', to: 'payment', label: '決済要求' },
    { id: 'queue-mail', from: 'queue', to: 'mail', label: '通知' },
    { id: 'orders-search', from: 'orders', to: 'search', label: '検索' },
    { id: 'payment-billing', from: 'payment', to: 'billing', label: '結果' },
    { id: 'mobile-orders', from: 'mobile', to: 'orders', label: '参照' },
  ],
};

const componentTree = {
  direction: 'down',
  root: {
    id: 'app',
    label: 'App',
    detail: '<App>',
    children: [
      {
        id: 'checkout',
        label: 'CheckoutPage',
        detail: '/checkout',
        children: [
          { id: 'header', label: 'Header', edgeLabel: 'user' },
          {
            id: 'cart',
            label: 'CartSummary',
            edgeLabel: 'cart',
            children: [
              { id: 'line', label: 'LineItem', edgeLabel: 'item' },
              { id: 'coupon', label: 'CouponField', edgeLabel: 'onApply' },
            ],
          },
          {
            id: 'payment',
            label: 'PaymentForm',
            edgeLabel: 'amount',
            children: [
              { id: 'card', label: 'CardInput', edgeLabel: 'value' },
              {
                id: 'address',
                label: 'AddressFields',
                edgeLabel: 'address',
                children: [
                  { id: 'postal', label: 'PostalCodeInput' },
                  { id: 'prefecture', label: 'PrefectureSelect' },
                ],
              },
              { id: 'submit', label: 'SubmitButton', edgeLabel: 'disabled' },
            ],
          },
        ],
      },
    ],
  },
  links: [
    { id: 'submit-event', from: 'submit', to: 'checkout', label: 'onSubmit' },
    { id: 'coupon-event', from: 'coupon', to: 'payment', label: 'discount' },
  ],
};

const sitemap = {
  direction: 'right',
  levels: ['サイト', 'セクション', 'ページ', '詳細'],
  maxDepth: 3,
  root: {
    id: 'top',
    label: 'トップ',
    detail: '/',
    children: [
      {
        id: 'product',
        label: '製品',
        children: [
          { id: 'features', label: '機能一覧' },
          { id: 'pricing', label: '料金' },
          {
            id: 'integrations',
            label: '連携',
            children: [
              { id: 'slack', label: 'Slack 連携' },
              { id: 'api', label: 'API', children: [{ id: 'webhook', label: 'Webhook 仕様' }] },
            ],
          },
        ],
      },
      {
        id: 'support',
        label: 'サポート',
        children: [
          {
            id: 'faq',
            label: 'よくある質問',
            children: [
              { id: 'faq-billing', label: '料金の質問' },
              { id: 'faq-account', label: 'アカウントの質問' },
            ],
          },
          { id: 'contact', label: 'お問い合わせ' },
        ],
      },
      {
        id: 'company',
        label: '会社情報',
        children: [
          { id: 'about', label: '概要' },
          { id: 'careers', label: '採用' },
        ],
      },
    ],
  },
  links: [{ id: 'pricing-dup', from: 'faq-billing', to: 'pricing', label: '料金表が重複', end: 'none' }],
};

export const BOARD_FIXTURES: readonly BoardFixture[] = [
  { name: 'bpmn-order', board: 'bpmn', input: orderProcess },
  { name: 'bpmn-retry', board: 'bpmn', input: retryProcess },
  { name: 'state-checkout', board: 'state-diagram', input: checkoutStates },
  { name: 'arch-map-checkout', board: 'architecture-map', input: checkoutMap },
  { name: 'tree-components', board: 'tree-diagram', input: componentTree },
  { name: 'tree-sitemap', board: 'tree-diagram', input: sitemap },
];
