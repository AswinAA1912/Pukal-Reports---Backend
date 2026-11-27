
CREATE proc [dbo].[Avg_Live_Sales_Report_1](@Fromdate varchar(150),@To_date varchar(150))
as
select One_Year_AVG_Qty as Y1,M6_AVG_Qty as M6,M2_AVG_Qty as M2,M1_Avg_Qty as LM,
M3_AVG_Qty as M3, M9_AVG_Qty as M9,
   Item_Name,Bill_Qty as Total_Qty,Product_Id,LOS.Brand,
LOS.Group_ST,
LOS.Bag,
LOS.Stock_Group,
LOS.S_Sub_Group_1,
LOS.Grade_Item_Group,
LOS.Item_Name_Modified,
LOS.POS_Group,
LOS.Active,
LOS.POS_Item_Name
-- M3_AVG_Qty
 
from Avg_Live_Sales_Fn_6(@Fromdate ,@To_date ) G left Join tbl_Stock_LOS LOS
  On G.Product_Id=LOS.Pro_Id 

 order By Bill_Qty desc


 
  
SELECT column_name as 'Column_Name',
case when  data_type  ='bigint'  then 'number'
else case when  data_type  ='int' then  'number' 
else case when  data_type  ='nvarchar' then  'string' 
else case when  data_type  ='varchar' then  'string'
else case when  data_type  ='datetime' then  'date'
else case when  data_type  ='decimal' then  'number' 
else case when  data_type  ='date' then  'date' 
else 'string' end end end end end end end as  'Data_Type'

FROM information_schema.ROUTINE_COLUMNS 
WHERE table_name = 'Sales_Report_Coloumn_Fn_2' 

  


--select Y_Avg_Qty  as Y1 , M6_AVG_Qty as M6,  M2_AVG_Qty as M2,M1_Avg_Qty as LM,
--G.[Stock_Group] ,bill_qty as Total_Qty
--from tbl_Stock_Group_Avg G ,Avg_Live_Sales_Fn_7(@Fromdate,@To_date) AV
--WHERE 
--  G.[Stock_Group] = AV.[Stock_Group] 
---- order By  CAST(dbo.GetNumericValue(Stock_Group)as decimal) asc


--DECLARE @colsSelect AS NVARCHAR(MAX), @colsPivot AS NVARCHAR(MAX), @query AS NVARCHAR(MAX);

---- Get distinct months
--WITH ctMonths AS (
--    SELECT  DAY(invoice_date)  as the_month
--    FROM   sales_inv_geninfo_ob AS SAL
--	 WHERE 
--     convert(date,SAL.invoice_date,102) >= convert(date,@Fromdate,102) 
--  and convert(date,SAL.invoice_date,102) <= convert(date,@To_date,102)
-- GROUP BY  DAY(invoice_date) 

--)

---- Generate dynamic columns
--SELECT 
--  @colsSelect = COALESCE(@colsSelect + ', ', '') + 'ISNULL(' + QUOTENAME(the_month) + ', 0) AS ' + QUOTENAME(the_month),
--  @colsPivot = COALESCE(@colsPivot + ', ', '') + QUOTENAME(the_month)
--FROM ctMonths
--ORDER BY the_month

---- Put dynamic columns into the SELECT statement
--SET @query = 
--    ' SELECT 
--           Stock_Group ,Item_Name_Modified, ' + @colsSelect + '
--    FROM (
        
--  SELECT   LOS.Stock_Group AS Stock_Group, LOS.Grade_Item_Group AS Item_Name_Modified,
--   DAY(invoice_date)  as the_month,sum( SALSTK.bill_qty )as Qty 
--FROM  sales_inv_geninfo_ob AS SAL, sales_inv_stk_info_ob AS SALSTK, 
--tbl_Stock_LOS AS LOS 
--WHERE SAL.tally_id = SALSTK.tally_id
--AND SALSTK.name_item_id = LOS.Stock_Tally_Id 
--     and convert(date,SAL.invoice_date,102) >= convert(date,'''+@Fromdate+''',102) 
--  and convert(date,SAL.invoice_date,102) <= convert(date,'''+@To_date+''',102)
--        GROUP BY LOS.Stock_Group, LOS.Grade_Item_Group,  DAY(invoice_date) 
--    ) AS pivotData
--    PIVOT (
--        SUM(Qty)
--        FOR the_month IN (' + @colsPivot  + ')
--    ) AS pivotTable';

-- EXECUTE(@query);
