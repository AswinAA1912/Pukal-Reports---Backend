import sql from 'mssql'
import { servError, dataFound, noData } from '../../res.mjs';
import { checkIsNumber, isEqualNumber, ISOString } from '../../helper_functions.mjs'


const ArrivalMaster = () => {

    const getArrivalEntry = async (req, res) => {
        try {
            const Fromdate = req.query?.Fromdate ? ISOString(req.query.Fromdate) : ISOString();
            const Todate = req.query?.Todate ? ISOString(req.query.Todate) : ISOString();
            const FromGodown = checkIsNumber(req?.query?.FromGodown) ? req?.query?.FromGodown : null;
            const ToGodown = checkIsNumber(req?.query?.ToGodown) ? req?.query?.ToGodown : null;
            const ProductId = checkIsNumber(req?.query?.ProductId) ? req?.query?.ProductId : null;
            const converted = isEqualNumber(req?.query?.convertedStatus, 1);
            const notConverted = isEqualNumber(req?.query?.convertedStatus, 0);

            const request = new sql.Request()
                .input('Fromdate', sql.Date, Fromdate)
                .input('Todate', sql.Date, Todate)
                .input('FromGodown', sql.Int, FromGodown)
                .input('ToGodown', sql.Int, ToGodown)
                .input('ProductId', sql.Int, ProductId)
                .query(`
                    SELECT 
    	                td.*,
		                pm.Product_Name,
                        COALESCE(gm_from.Godown_Name, 'Unknown') AS FromLocation,
                        COALESCE(gm_to.Godown_Name, 'Unknown') AS ToLocation,
                        ttc.Arrival_Id, 
                        ttc.Trip_Id,
                        COALESCE(vt.Voucher_Type, 'Unknown') AS Bill_Type,
                        COALESCE ((
                            SELECT TOP (1) 1
                            FROM tbl_PurchaseOrderDeliveryDetails 
                            WHERE Trip_Item_SNo = td.Arr_Id
                        ), 0) AS ConvertedAsOrder, 
                        COALESCE ((
                            SELECT TOP (1) 1
                            FROM tbl_Purchase_Order_Inv_Stock_Info 
                            WHERE DeliveryId = td.Arr_Id
                        ), 0) AS ConvertedAsInvoice,
                        COALESCE(cb.Name, 'Not found') AS createdByGet,
                        CASE WHEN tm.TripStatus IN ('Canceled', 'Cancelled') THEN 1 ELSE 0 END AS isCancelledTrip
                    FROM tbl_Trip_Arrival AS td
                    LEFT JOIN tbl_Product_Master AS pm
                        ON pm.Product_Id = td.Product_Id
                    LEFT JOIN tbl_Godown_Master AS gm_from
                        ON gm_from.Godown_Id = td.From_Location
                    LEFT JOIN tbl_Godown_Master AS gm_to
                        ON gm_to.Godown_Id = td.To_Location
                    LEFT JOIN tbl_Trip_Details AS ttc
                        ON ttc.Arrival_Id =  td.Arr_Id
                    LEFT JOIN tbl_Trip_Master AS tm
                        ON tm.Trip_Id = ttc.Trip_Id
                    LEFT JOIN tbl_Voucher_Type AS vt
                        ON vt.Vocher_Type_Id = tm.VoucherType
                    LEFT JOIN tbl_Users AS cb ON cb.UserId = td.Created_By
                    WHERE 
		                td.Arrival_Date BETWEEN @Fromdate AND @Todate
                        ${FromGodown ? ' AND td.From_Location = @FromGodown ' : ''}
                        ${ToGodown ? ' AND td.To_Location = @ToGodown ' : ''}
                        ${ProductId ? ' AND td.Product_Id = @ProductId ' : ''}
                        ${converted ? ' AND ttc.Arrival_Id IS NOT NULL ' : ''}
                        ${notConverted ? ' AND ttc.Arrival_Id IS NULL ' : ''}
                    -- alter history
                    SELECT ah.*, u.Name AS alterByGet 
                    FROM tbl_Alteration_History AS ah
                    LEFT JOIN tbl_Users AS u ON u.UserId = ah.alterBy
                    WHERE 
                        alteredTable = 'tbl_Trip_Arrival' 
                        AND alteredRowId IN (SELECT Arr_Id FROM tbl_Trip_Arrival WHERE Arrival_Date BETWEEN @Fromdate AND @Todate)`
                );

            const result = await request;

            const [arrival, alterHistory] = result.recordsets;

            const arrivalWithHistory = arrival.map(item => ({
                ...item,
                alterationHistory: alterHistory.filter(ah => isEqualNumber(ah.alteredRowId, item.Arr_Id))
            }))

            if (arrivalWithHistory.length > 0) {
                dataFound(res, arrivalWithHistory)
            } else {
                noData(res)
            }
        } catch (e) {
            servError(e, res);
        }
    }

    return {
        getArrivalEntry
    }
}

export default ArrivalMaster();