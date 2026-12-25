import express from 'express';
import stockAndPurchase from '../controller/Reports/stockAndPurchase.mjs';
import storageStockReport from '../controller/Reports/storageStockReport.mjs';
import expences from '../controller/Masters/expences.mjs';
import {
    onlineSalesReport, onlineSalesReportItem, unitEconomicsReport, onlineSalesReportLOL, onlineSalesReportItemLOL, SalesGraphCard, onlinePurchaseReport,
    onlinePurchaseReportItem, PurchaseGraphCard, SaleOrderReport, SaleOrderReportItem, PurchaseOrderReport, PurchaseOrderItemReport,
    StockValueGraph, StockValueReport, StaffBasedReport, costcenterList, StaffBasedReportLOS,
    OnlinePaymentReport, costingReport, directExpenseCostingReport, DebtorsCreditors, StaffBasedCount, DayAbstractReport, DayStockAbstractReport,
    CashBoxReport, PendingSaleOrderReport, PendingSaleOrderReportItem,
    adminunitEconomicsReport,
    adminunitEconomicsReportsync,
    GodownInstockSummary,
    StockInOutProcess,
    BankBoxReport,
    CashListDetailedReport,
    BankListDetailedReport,
    SalesDeliveryCummulativeReport,
    SalesDeliveryDaywiseReport,
    OverallStaffBasedCategorywiseReport,
    getEmployeeReportGroupEmployees,
    getEmployeeReportEmployeeInvoices,
    RateMasterAdmin,
    invoicewithitems,
    reportingDetailedList,
    godownStockBadge,
    ItemwiseStockBadge,
    TransactionBatchStockReportByProId,
    TransactionBatchStockReportByProIdandGodownId,
    PurchaseOrderTripItemDetails,
    onlinePurchaseReportItemByOrderId,
    PurchaseOrderPaymentReport,
    AccountingOutstadingReport,
    ReportingOnlineTripArrivalList,
    ReportingOnlinePurchaseList,
    ReportingOnlinePurchasePaymentList,
    ReportingOnlinePaymentList,
    ReportingOnlineJournalList,
    BatchStockReport,
    BatchStockReportGodownwise,
    RecievablePayableMgtReport,
    PendingPurchaseeOrderReport,
    PendingPurchaseOrderReportItem,
    onlineSalesCoolieReport,
    TripDetailedReport,
    TripDetailedChallan,
    RecievablePayableReport,
    ProductionDetailedReport,
    SalesReportPaymentDetails,
} from '../controller/Reports/externalAPI.mjs';
import receiptReport from '../controller/Reports/receiptReport.mjs';
import { lrReportUploadgetMobile } from '../controller/Reports/shetSheetReport.mjs';
import {
    MenuSettings, executeSP, saveReportSettings, getReportList, getReportEditData, updateReportSettings, getReportsByParent, executeReportByTemplate, deleteReport, updateEmployeeReportGroup, createEmployeeReportGroup,
    getEmployeeReportGroups, createSalesStockGodown, getSalesStockGodown, updateSalesStockGodown,
    getBatchPresets, saveBatchPreset, deleteBatchPreset
} from '../controller/Reports/reportsettings.mjs';
import { getStockDifferenceReport } from '../controller/Reports/stockDifferenceReport.mjs';
import PurchaseOrder from '../controller/Purchase/PurchaseOrder.mjs';

const ReportRouter = express.Router();

// stock & sales reports
ReportRouter.get('/salesReport/ledger', stockAndPurchase.salesReport);
ReportRouter.get('/salesReport/products', stockAndPurchase.porductBasedSalesResult);
ReportRouter.get('/salesReport/ledger/itemDetails', stockAndPurchase.salesItemDetails);

// storage stock mobile reports
ReportRouter.get('/storageStock/itemWiseMobile', storageStockReport.getStorageStockItemWiseMobile);
ReportRouter.get('/storageStock/godownWiseMobile', storageStockReport.getStorageStockGodownWiseMobile);
ReportRouter.get('/storageStock/godownitemWise', storageStockReport.getStorageStockGodownitemWise);
// expenses reports
ReportRouter.get('/itemexpenseReport', expences.itemsTransactionExpandable);
ReportRouter.get('/godownexpenseReport', expences.godownTransactionExpandable);
ReportRouter.get('/godownitemOutexpandable', expences.godownTransactionoutExpandable);
ReportRouter.get('/godownitemInexpandable', expences.godownTransactioninExpandable);
ReportRouter.get('/godownitemprocess', expences.godownTransactionprocessExpandable);

// shetSheet reports
ReportRouter.get('/shetSheetReport', lrReportUploadgetMobile);

//stockDifference reports
ReportRouter.get('/stockDifference/report', getStockDifferenceReport);

// external APIs
ReportRouter.get('/externalAPI/onlineSalesReport', onlineSalesReport);
ReportRouter.get('/externalAPI/onlineSalesReportItem', onlineSalesReportItem);
ReportRouter.get('/externalAPI/unitEconomicsReport', unitEconomicsReport);
ReportRouter.get('/externalAPI/adminunitEconomics', adminunitEconomicsReport);
ReportRouter.get('/externalAPI/adminunitEconomicsSync', adminunitEconomicsReportsync);
ReportRouter.get('/externalAPI/onlineSalesReportLOL', onlineSalesReportLOL);
ReportRouter.get('/externalAPI/onlineSalesReportItemLOL', onlineSalesReportItemLOL);
ReportRouter.get('/externalAPI/SalesReportPaymentDetails', SalesReportPaymentDetails);
ReportRouter.get('/externalAPI/SalesGraph', SalesGraphCard);
ReportRouter.get('/externalAPI/onlinePurchaseReport', onlinePurchaseReport);
ReportRouter.get('/externalAPI/onlinePurchaseReportItem', onlinePurchaseReportItem);
ReportRouter.get('/externalAPI/onlinePurchaseReportItemByOrderId', onlinePurchaseReportItemByOrderId);
ReportRouter.get('/externalAPI/PurchaseGraph', PurchaseGraphCard);
ReportRouter.get('/externalAPI/SaleOrderReport', SaleOrderReport);
ReportRouter.get('/externalAPI/SaleOrderReportItem', SaleOrderReportItem);
ReportRouter.get('/externalAPI/PurchaseOrderReport', PurchaseOrderReport);
ReportRouter.get('/externalAPI/PurchaseOrderReportItem', PurchaseOrderItemReport);
ReportRouter.get('/externalAPI/StockValueGraph', StockValueGraph);
ReportRouter.get('/externalAPI/expenses', OnlinePaymentReport);
ReportRouter.get('/externalAPI/costing', costingReport);
ReportRouter.get('/externalAPI/directExpenseCosting', directExpenseCostingReport);
ReportRouter.get('/externalAPI/stockValue', StockValueReport);
ReportRouter.get('/externalAPI/staffbased', StaffBasedReport);
ReportRouter.get('/externalAPI/debtorsCreditors', DebtorsCreditors);
ReportRouter.get('/externalAPI/staffBasedCount', StaffBasedCount);
ReportRouter.get('/externalAPI/costCenter', costcenterList);
ReportRouter.get('/externalAPI/staffbased', StaffBasedReportLOS);
ReportRouter.get('/externalAPI/dayAbstract', DayAbstractReport);
ReportRouter.get('/externalAPI/dayStockAbstract', DayStockAbstractReport);
ReportRouter.get('/externalAPI/cashbox', CashBoxReport);
ReportRouter.get('/externalAPI/Bankbox', BankBoxReport);
ReportRouter.get('/externalAPI/pendingSaleOrder', PendingSaleOrderReport);
ReportRouter.get('/externalAPI/pendingSaleOrderItem', PendingSaleOrderReportItem);
ReportRouter.get('/externalAPI/pendingPurchaseOrder', PurchaseOrder.getPurchaseOrder);
ReportRouter.get('/externalAPI/godownSummaryInstock', GodownInstockSummary);
ReportRouter.get('/externalAPI/cashListDetailed', CashListDetailedReport);
ReportRouter.get('/externalAPI/bankListDetailed', BankListDetailedReport);
ReportRouter.get('/externalAPI/stockinoutprocess', StockInOutProcess);
ReportRouter.get('/receipt/chequeTransaction', receiptReport.getChequeTransaction);
ReportRouter.get('/receipt/chequeAccounts', receiptReport.getChequeAccounts);
ReportRouter.get('/receipt/chequeCreditAccounts', receiptReport.getChequeCreditAccounts);
ReportRouter.get('/receipt/chequeVoucherTypes', receiptReport.getChequeVoucherTypes);
ReportRouter.get('/externalAPI/recievablePayable', RecievablePayableReport);
ReportRouter.get('/externalAPI/salesDeliveryCummulative', SalesDeliveryCummulativeReport);
ReportRouter.get('/externalAPI/salesDeliveryDaywise', SalesDeliveryDaywiseReport);
ReportRouter.get('/externalAPI/overallStaffCategorywise', OverallStaffBasedCategorywiseReport);
ReportRouter.get('/externalAPI/overallStaffCategorywise/employees', getEmployeeReportGroupEmployees);
ReportRouter.get('/externalAPI/overallStaffCategorywise/invoices', getEmployeeReportEmployeeInvoices);
ReportRouter.get('/externalAPI/rateMasterAdmin', RateMasterAdmin);
ReportRouter.get('/externalAPI/overallStaffCategorywise/invoicewithitems', invoicewithitems);
ReportRouter.get('/externalAPI/reportingDetailedList', reportingDetailedList);
ReportRouter.get('/externalAPI/godownStockBadge', godownStockBadge);
ReportRouter.get('/externalAPI/itemwiseBadge', ItemwiseStockBadge);
ReportRouter.get('/externalAPI/transactionBatchStockReportByProId', TransactionBatchStockReportByProId);
ReportRouter.get('/externalAPI/transactionBatchStockReportByProIdandGodownId', TransactionBatchStockReportByProIdandGodownId);
ReportRouter.get('/externalAPI/purchaseOrderTripItemDetails', PurchaseOrderTripItemDetails);
ReportRouter.get('/externalAPI/purchaseOrderPayment', PurchaseOrderPaymentReport);
ReportRouter.get('/externalAPI/accountingOutstanding', AccountingOutstadingReport);
ReportRouter.get('/externalAPI/reportingOnlineTripArrivalList', ReportingOnlineTripArrivalList);
ReportRouter.get('/externalAPI/reportingOnlinePurchaseList', ReportingOnlinePurchaseList);
ReportRouter.get('/externalAPI/reportingOnlinePurchasePaymentList', ReportingOnlinePurchasePaymentList);
ReportRouter.get('/externalAPI/reportingOnlinePaymentList', ReportingOnlinePaymentList);
ReportRouter.get('/externalAPI/reportingOnlineJournalList', ReportingOnlineJournalList);
ReportRouter.get('/externalAPI/batchStockReport', BatchStockReport);
ReportRouter.get('/externalAPI/batchStockReportGodown', BatchStockReportGodownwise);
ReportRouter.get('/externalAPI/recievablepayablemgt', RecievablePayableMgtReport);
ReportRouter.get('/externalAPI/onlineSalesCoolie', onlineSalesCoolieReport);
ReportRouter.get('/externalAPI/tripDetailedReport', TripDetailedReport);
ReportRouter.get('/externalAPI/tripDetailedChallan', TripDetailedChallan);
ReportRouter.get('/externalAPI/productionDetailedReport', ProductionDetailedReport);



// settings reports
ReportRouter.get('/settings/MenuSettings', MenuSettings);
ReportRouter.post('/settings/executeSP', executeSP);
ReportRouter.post('/settings/saveReport', saveReportSettings);
ReportRouter.get('/settings/reportList', getReportList);
ReportRouter.get('/settings/editreport', getReportEditData);
ReportRouter.put('/settings/updatereport', updateReportSettings);
ReportRouter.get('/settings/byParent', getReportsByParent);
ReportRouter.get('/settings/getreport', executeReportByTemplate);
ReportRouter.delete('/settings/deleteReport/:reportId', deleteReport);

// storage stock value reports
ReportRouter.get('/storageStock/stockvalueitem', storageStockReport.getStorageStockValueItemWise);
ReportRouter.get('/storageStock/stockvaluegodown', storageStockReport.getStorageStockValueGodownWise);


ReportRouter.put('/settings/updateEmployeeReportGroup', updateEmployeeReportGroup);
ReportRouter.post('/settings/createEmployeeReportGroup', createEmployeeReportGroup);
ReportRouter.get('/settings/getEmployeeReportGroups', getEmployeeReportGroups);



ReportRouter.post('/settings/salesstockgodown', createSalesStockGodown)
ReportRouter.put('/settings/salesstockgodown', updateSalesStockGodown)
ReportRouter.get('/settings/salesstockgodown', getSalesStockGodown)

// batch export presets
ReportRouter.get('/settings/batchPresets', getBatchPresets);
ReportRouter.post('/settings/batchPresets', saveBatchPreset);
ReportRouter.delete('/settings/batchPresets/:id', deleteBatchPreset);

export default ReportRouter;