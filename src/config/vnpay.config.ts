export const vnpConfig = {
  vnp_TmnCode: 'TJT07BK1',
  vnp_HashSecret: 'GOEKTIMQIV7EX55TMPMQCHJ6VSHUANB4',
  vnp_Url: 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html',
  vnp_Api: 'https://sandbox.vnpayment.vn/merchant_webapi/api/transaction',
  vnp_ReturnUrl: `${process.env.BE_URL}/orders/vnpay_return`,
  frontend_Success_Url: `${process.env.FE_URL}`,
};