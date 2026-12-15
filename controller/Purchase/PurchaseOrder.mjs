import sql from 'mssql'
import { noData, sentData, servError } from '../../res.mjs';
import {
    isEqualNumber, ISOString, Addition,
    toNumber, toArray, isValidNumber,
    Subraction
} from '../../helper_functions.mjs';
import { activeMapSql, orderInvoiceQtySql } from './tripPurchaseMapping.mjs';

const findProductDetails = (arr = [], productid) =>
    arr.find(obj => isEqualNumber(obj.Product_Id, productid)) ?? {};

// ${isValidNumber(Retailer_Id) ? ' AND pogi.Retailer_Id = @retailer ' : ''}
// ${isValidNumber(Created_by)  ? ' AND pogi.Created_by  = @creater '  : ''}
// ${isValidNumber(VoucherType) ? ' AND pogi.VoucherType = @VoucherType ' : ''}

// ─── GET query builder ──────────────────────────────────────────────────────────
// Invoices of an order: invoices created from the order, mapped to it (tbl_PO_PI_Map) or mapped to the same
// trip sheet lines (see orderInvoiceQtySql). Payments, journals and debit notes follow those invoices.
const purchaseOrderQuery = (Retailer_Id, Created_by, VoucherType) => `
DECLARE @PO TABLE (PO_Id BIGINT PRIMARY KEY);
INSERT INTO @PO (PO_Id)
SELECT pogi.PO_Id
FROM tbl_Purchase_Order_General_Info AS pogi
WHERE
	pogi.Po_Date BETWEEN @Fromdate AND @Todate
    ${isValidNumber(Retailer_Id) ? ' AND pogi.Retailer_Id = @retailer ' : ''}
    ${isValidNumber(Created_by) ? ' AND pogi.Created_by  = @creater ' : ''}
    ${isValidNumber(VoucherType) ? ' AND pogi.VoucherType = @VoucherType ' : ''};
-- invoice qty that belongs to each order, per invoice and item
DECLARE @Link TABLE (PO_Id BIGINT, PIN_Id BIGINT, Item_Id INT, Qty DECIMAL(18, 2), Link_Type NVARCHAR(10));
INSERT INTO @Link (PO_Id, PIN_Id, Item_Id, Qty, Link_Type)
SELECT x.PO_Id, x.PIN_Id, x.Item_Id, x.Qty, x.Link_Type
FROM (${orderInvoiceQtySql({ poIn: 'SELECT PO_Id FROM @PO' })}) AS x;
DECLARE @Inv TABLE (PO_Id BIGINT, PIN_Id BIGINT, Link_Type NVARCHAR(10));
INSERT INTO @Inv (PO_Id, PIN_Id, Link_Type)
SELECT PO_Id, PIN_Id, MAX(Link_Type) FROM @Link GROUP BY PO_Id, PIN_Id;
-- ******************** 1: Purchase Order General Info ********************
SELECT
    pogi.*,
    lol.*,
    COALESCE(rm.Retailer_Name, 'unknown') AS Retailer_Name,
    COALESCE(bm.BranchName, 'unknown') AS Branch_Name,
    COALESCE(cb.Name, 'unknown') AS Created_BY_Name,
    COALESCE(v.Voucher_Type, 'unknown') AS VoucherTypeGet,
	COALESCE(sts.Status, '') statusGet
FROM tbl_Purchase_Order_General_Info AS pogi
LEFT JOIN tbl_Retailers_Master AS rm ON rm.Retailer_Id = pogi.Retailer_Id
LEFT JOIN tbl_Ledger_LOL AS lol ON lol.Ret_Id = pogi.Retailer_Id
LEFT JOIN tbl_Branch_Master AS bm ON bm.BranchId = pogi.Branch_Id
LEFT JOIN tbl_Users AS cb ON cb.UserId = pogi.Created_by
LEFT JOIN tbl_Voucher_Type AS v ON v.Vocher_Type_Id = pogi.VoucherType
LEFT JOIN tbl_Status AS sts ON sts.Status_Id = pogi.Po_Status
JOIN @PO AS fil ON fil.PO_Id = pogi.PO_Id
ORDER BY pogi.Po_Date DESC, pogi.Created_on DESC;
-- ******************** 2: Purchase Order Stock Info ********************
SELECT
    posi.*,
    COALESCE(pm.Product_Name, 'not available') AS Product_Name,
    COALESCE(pm.Product_Image_Name, 'not available') AS Product_Image_Name,
    COALESCE(u.Units, 'not available') AS UOM,
    COALESCE(b.Brand_Name, 'not available') AS BrandGet
FROM tbl_Purchase_Order_Stock_Info AS posi
LEFT JOIN tbl_Product_Master AS pm ON pm.Product_Id = posi.Item_Id
LEFT JOIN tbl_UOM AS u ON u.Unit_Id = posi.Unit_Id
LEFT JOIN tbl_Brand_Master AS b ON b.Brand_Id = pm.Brand
JOIN @PO AS fil ON fil.PO_Id = posi.PO_Id
ORDER BY posi.PO_Id, posi.Serial_No ASC;
-- ******************** 3: Purchase Order Staff Info ********************
SELECT
    posti.PO_Id,
    posti.Emp_Id,
    posti.Emp_Type_Id,
    COALESCE(c.Cost_Center_Name, 'unknown') AS EmpName,
    COALESCE(cc.Cost_Category,   'unknown') AS EmpType
FROM tbl_Purchase_Order_Staff_Info AS posti
LEFT JOIN tbl_ERP_Cost_Center   AS c  ON c.Cost_Center_Id   = posti.Emp_Id
LEFT JOIN tbl_ERP_Cost_Category AS cc ON cc.Cost_Category_Id = posti.Emp_Type_Id
JOIN @PO AS fil ON fil.PO_Id = posti.PO_Id;
-- ******************** 4: Purchase Order Parameter Info ********************
SELECT
	popi.*,
	-- order parameters are saved against the module parameter list (masters/moduleParameters), not tbl_Paramet_Master
	COALESCE(mp.parameterName, '') AS parameterNameGet,
	COALESCE(mp.dataType, '') AS parameterDataType
FROM tbl_Purchase_Order_Parameter_Info AS popi
LEFT JOIN tbl_Module_Parameters AS mp ON mp.numID = TRY_CAST(popi.ParameterId AS BIGINT)
JOIN @PO AS fil ON fil.PO_Id = popi.PO_Id;
-- ******************** 5: Trip sheet lines mapped to the order (active trips only) ********************
SELECT
	a.Doc_Id AS orderId,
	a.Map_Id AS mapId,
	a.Arr_Id AS arrivalId,
	a.Item_Id AS productId,
	COALESCE(pm.Product_Name, 'unknown') AS productNameGet,
	a.Map_Qty AS quantity,
	ta.Gst_Rate AS itemRate,
	ta.To_Location AS godownId,
	COALESCE(gm.Godown_Name, '') AS godownName,
    tm.Trip_Id AS tripId,
    tm.TR_INV_ID AS tripNumber,
    tm.Trip_Date AS tripDate,
    COALESCE(NULLIF(tm.TripStatus, ''), 'New') AS tripStatus
FROM (${activeMapSql('PO')}) AS a
JOIN tbl_Trip_Master AS tm ON tm.Trip_Id = a.Trip_Id
LEFT JOIN tbl_Trip_Arrival AS ta ON ta.Arr_Id = a.Arr_Id
LEFT JOIN tbl_Product_Master AS pm ON pm.Product_Id = a.Item_Id
LEFT JOIN tbl_Godown_Master AS gm ON gm.Godown_Id = ta.To_Location
JOIN @PO AS fil ON fil.PO_Id = a.Doc_Id
ORDER BY a.Doc_Id, tm.Trip_Id, a.Map_Id;
-- ******************** 6: Purchase Invoice General Info ********************
SELECT
    i.PO_Id AS orderId,
    pigi.PIN_Id AS invId,
    pigi.Po_Inv_No AS invNumber,
    pigi.Po_Inv_Date AS invDate,
    i.Link_Type AS linkType,
    CASE WHEN i.Link_Type = 'DIRECT' THEN 1 ELSE 0 END AS isDirect,
    CASE i.Link_Type WHEN 'DIRECT' THEN 'From Order' WHEN 'MANUAL' THEN 'Mapped' ELSE 'Via Trip' END AS linkTypeGet,
    rm.Retailer_Name AS retailerNameGet,
    v.Voucher_Type AS voucherTypeGet,
    bm.BranchName AS branchNameGet,
    COALESCE(sts.Status, '') AS deliveryStatusGet,
    COALESCE(pigi.Total_Invoice_value, 0) AS invValue
FROM @Inv AS i
JOIN tbl_Purchase_Order_Inv_Gen_Info AS pigi ON pigi.PIN_Id = i.PIN_Id
LEFT JOIN tbl_Retailers_Master AS rm ON rm.Retailer_Id = pigi.Retailer_Id
LEFT JOIN tbl_Voucher_Type AS v ON v.Vocher_Type_Id = pigi.Voucher_Type
LEFT JOIN tbl_Branch_Master AS bm ON bm.BranchId = pigi.Branch_Id
LEFT JOIN tbl_Status AS sts ON sts.Status_Id = pigi.Cancel_status
ORDER BY i.PO_Id, pigi.Po_Inv_Date, pigi.PIN_Id;
-- ******************** 7: Invoice qty that belongs to the order, per item ********************
SELECT
    k.PO_Id AS orderId,
    k.PIN_Id AS invId,
	k.Item_Id AS productId,
	COALESCE(pm.Product_Name, 'unknown') AS productNameGet,
	k.Qty AS quantity,
	s.Rate AS itemRate,
	s.godownName
FROM @Link AS k
LEFT JOIN (
    SELECT pisi.PIN_Id, pisi.Item_Id, SUM(COALESCE(pisi.Act_Qty, 0)) AS Qty, MAX(pisi.Item_Rate) AS Rate,
        MAX(COALESCE(gm.Godown_Name, '')) AS godownName
    FROM tbl_Purchase_Order_Inv_Stock_Info AS pisi
    LEFT JOIN tbl_Godown_Master AS gm ON gm.Godown_Id = pisi.Location_Id
    WHERE pisi.PIN_Id IN (SELECT PIN_Id FROM @Inv)
    GROUP BY pisi.PIN_Id, pisi.Item_Id
) AS s ON s.PIN_Id = k.PIN_Id AND s.Item_Id = k.Item_Id
LEFT JOIN tbl_Product_Master AS pm ON pm.Product_Id = k.Item_Id
ORDER BY k.PO_Id, k.PIN_Id, k.Item_Id;
-- ******************** 8: Payments against the invoices ********************
SELECT
    pgi.pay_id AS receiptId,
    pgi.payment_invoice_no AS receiptNumber,
    pgi.payment_date AS receiptDate,
    pbi.Debit_Amo AS receiptAmount,
    pigi.PIN_Id AS invId,
    pbi.bill_name AS invNumber
FROM tbl_Payment_Bill_Info AS pbi
JOIN tbl_Payment_General_Info AS pgi ON pgi.pay_id = pbi.payment_id AND pgi.status <> 0
JOIN tbl_Purchase_Order_Inv_Gen_Info AS pigi ON pigi.PIN_Id = pbi.pay_bill_id AND pigi.Po_Inv_No = pbi.bill_name
WHERE pbi.JournalBillType = 'PURCHASE PAYMENT'
    AND pigi.PIN_Id IN (SELECT PIN_Id FROM @Inv);
-- ******************** 9: Journals against the invoices ********************
SELECT
	jgi.JournalId AS receiptId,
	jgi.JournalVoucherNo AS receiptNumber,
	jgi.JournalDate AS receiptDate,
	jbr.Amount AS receiptAmount,
	jbr.RefId AS invId,
	jbr.RefNo AS invNumber
FROM tbl_Journal_Bill_Reference AS jbr
JOIN tbl_Journal_General_Info AS jgi ON jgi.JournalId = jbr.JournalId AND jgi.JournalStatus <> 0
WHERE jbr.RefType = 'PURCHASE' AND jbr.DrCr = 'Dr'
    AND jbr.RefId IN (SELECT PIN_Id FROM @Inv);
-- ******************** 10: Debit notes raised on the invoices (active, same party) ********************
SELECT
	dngi.DB_Id AS creditNoteId,
	dngi.DB_Date AS creditNoteDate,
	dngi.DB_Inv_No AS creditNoteNumber,
	pigi.PIN_Id AS invId,
	dngi.Ref_Inv_Number AS invNumber,
	dngi.Total_Invoice_value AS TotalValue
FROM tbl_Debit_Note_Gen_Info AS dngi
JOIN tbl_Purchase_Order_Inv_Gen_Info AS pigi
    ON TRIM(pigi.Po_Inv_No) = TRIM(dngi.Ref_Inv_Number) AND pigi.Retailer_Id = dngi.Retailer_Id
WHERE COALESCE(dngi.Cancel_status, '1') <> '0'
    AND pigi.PIN_Id IN (SELECT PIN_Id FROM @Inv);
-- ******************** 11: Trip sheets of the invoices ********************
SELECT DISTINCT
    b.Doc_Id AS invId,
    tm.Trip_Id AS tripId,
    tm.TR_INV_ID AS tripNumber,
    tm.Trip_Date AS tripDate,
    COALESCE(NULLIF(tm.TripStatus, ''), 'New') AS tripStatus
FROM (${activeMapSql('PI')}) AS b
JOIN tbl_Trip_Master AS tm ON tm.Trip_Id = b.Trip_Id
WHERE b.Doc_Id IN (SELECT PIN_Id FROM @Inv);
`;

// Pending: nothing done yet, Completed: every order line fully done, otherwise Partially
const qtyStatus = (lines, doneKey) => {
    const ordered = toArray(lines).filter(line => toNumber(line.Bill_Qty) > 0);
    const done = ordered.reduce((sum, line) => Addition(sum, Math.max(toNumber(line[doneKey]), 0)), 0);
    if (ordered.length === 0 || done <= 0) return 'Pending';
    return ordered.every(line => toNumber(line[doneKey]) >= toNumber(line.Bill_Qty)) ? 'Completed' : 'Partially';
};


// ─── Controller ────────────────────────────────────────────────────────────────
const PurchaseOrder = () => {

    // ── GET ──────────────────────────────────────────────────────────────────
    const getPurchaseOrder = async (req, res) => {
        try {
            const { Retailer_Id, Created_by, VoucherType } = req.query;

            const Fromdate = req.query?.Fromdate ? ISOString(req.query.Fromdate) : ISOString();
            const Todate = req.query?.Todate ? ISOString(req.query.Todate) : ISOString();

            const request = new sql.Request()
                .input('Fromdate', Fromdate)
                .input('Todate', Todate)
                .input('retailer', Retailer_Id)
                .input('creater', Created_by)
                .input('VoucherType', VoucherType);

            const result = await request.query(
                purchaseOrderQuery(Retailer_Id, Created_by, VoucherType)
            );

            const [
                purchaseOrderGeneralResult,
                purchaseOrderStockResult,
                purchaseOrderStaffResult,
                purchaseOrderParameter,
                purchaseOrderTripResult,
                purchaseInvoiceGeneralResult,
                purchaseInvoiceStockResult,
                paymentResult,
                journalResult,
                debitNoteResult,
                invoiceTripResult
            ] = result.recordsets.map(toArray);

            const output = purchaseOrderGeneralResult.map(row => {
                const stockItems = purchaseOrderStockResult.filter(item => isEqualNumber(item.PO_Id, row.PO_Id));
                const staffInvolved = purchaseOrderStaffResult.filter(staff => isEqualNumber(staff.PO_Id, row.PO_Id));
                const parameterInvolved = purchaseOrderParameter.filter(param => isEqualNumber(param.PO_Id, row.PO_Id));
                const tripProducts = purchaseOrderTripResult.filter(trip => isEqualNumber(trip.orderId, row.PO_Id));

                // invoice
                const invoiceInfo = purchaseInvoiceGeneralResult.filter(inv => isEqualNumber(inv.orderId, row.PO_Id));

                const invoiceWithOtherDetails = invoiceInfo.map(inv => {
                    // qty of this invoice that belongs to this order (same invoice can sit under several orders)
                    const stockInfo = purchaseInvoiceStockResult.filter(stock => (
                        isEqualNumber(stock.invId, inv.invId) && isEqualNumber(stock.orderId, row.PO_Id)
                    ));

                    // payment, journal and debit note details
                    const paymentGI = paymentResult.filter(payment => isEqualNumber(payment.invId, inv.invId));
                    const journalGI = journalResult.filter(journal => isEqualNumber(journal.invId, inv.invId));
                    const debitNoteGI = debitNoteResult.filter(debit => isEqualNumber(debit.invId, inv.invId));

                    return {
                        ...inv,
                        invoicedProduct: stockInfo,
                        receiptInfo: [...paymentGI, ...journalGI],
                        creditNoteInfo: debitNoteGI,
                        tripDetails: invoiceTripResult.filter(trip => isEqualNumber(trip.invId, inv.invId)),
                    };
                });

                // Unique trips mapped to this purchase order
                const uniqueTripsMap = new Map();
                tripProducts.forEach(trip => {
                    if (trip.tripId && !uniqueTripsMap.has(trip.tripId)) {
                        uniqueTripsMap.set(trip.tripId, {
                            tripId: trip.tripId, tripNumber: trip.tripNumber, tripDate: trip.tripDate, tripStatus: trip.tripStatus
                        });
                    }
                });

                const stockWithParameter = stockItems.map(stock => {
                    const invProQuantity = invoiceWithOtherDetails.reduce((acc, inv) => {
                        const productStock = inv.invoicedProduct.reduce((itemAcc, item) => {
                            if (isEqualNumber(item.productId, stock.Item_Id)) {
                                return Addition(itemAcc, item.quantity);
                            }
                            return itemAcc;
                        }, 0);
                        return Addition(acc, productStock);
                    }, 0);

                    const tripAssigned = tripProducts.filter(trip => isEqualNumber(trip.productId, stock.Item_Id));
                    const inwardQuantity = tripAssigned.reduce((acc, trip) => Addition(acc, trip.quantity), 0);

                    return {
                        ...stock,
                        parameters: parameterInvolved.filter(param => isEqualNumber(param.ItemId, stock.Item_Id)),
                        tripAssigned,
                        inwardQuantity,
                        pendingInwardQty: Subraction(stock.Bill_Qty, inwardQuantity),
                        pendingInvoiceWeight: Subraction(stock.Bill_Qty, invProQuantity),
                        convertedQuantity: invProQuantity
                    }
                })

                const remainingByItem = new Map();
                const shareByItem = (key, total, lineQty) => {
                    if (!remainingByItem.has(key)) remainingByItem.set(key, toNumber(total));
                    const share = Math.min(Math.max(remainingByItem.get(key), 0), toNumber(lineQty));
                    remainingByItem.set(key, Subraction(remainingByItem.get(key), share));
                    return share;
                };
                const productsList = stockWithParameter.map(stock => {
                    const inward = shareByItem(`in-${stock.Item_Id}`, stock.inwardQuantity, stock.Bill_Qty);
                    const invoiced = shareByItem(`inv-${stock.Item_Id}`, stock.convertedQuantity, stock.Bill_Qty);
                    return {
                        ...stock,
                        inwardQuantity: inward,
                        pendingInwardQty: Subraction(stock.Bill_Qty, inward),
                        convertedQuantity: invoiced,
                        pendingInvoiceWeight: Subraction(stock.Bill_Qty, invoiced),
                    };
                });

                return {
                    ...row,
                    // quantity based: Completed only when every order line is fully covered
                    invoiceStatusGet: qtyStatus(productsList, 'convertedQuantity'),
                    tripStatusGet: qtyStatus(productsList, 'inwardQuantity'),
                    Products_List: productsList,
                    Staff_Involved_List: staffInvolved,
                    ConvertedInvoice: invoiceWithOtherDetails,
                    tripDetails: Array.from(uniqueTripsMap.values()),
                    // trip sheet lines mapped to the order (trip, item, mapped qty, godown)
                    tripMappings: tripProducts
                };
            });

            if (output.length === 0) return noData(res);

            sentData(res, output);

        } catch (e) {
            servError(e, res);
        }
    };

    return {
        getPurchaseOrder,
    };
};

export default PurchaseOrder();
