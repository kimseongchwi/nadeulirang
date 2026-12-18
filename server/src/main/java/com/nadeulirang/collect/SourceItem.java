package com.nadeulirang.collect;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

import com.nadeulirang.collect.Fees.FeeStatus;

/**
 * 한 원천이 한 대상에 대해 말한 값을 가공한 것. source_item 테이블의 한 행이다.
 *
 * null은 '원천이 주지 않았다'는 뜻이다. kind가 null이면 검토 대기, 날짜가 null이면 일정 미확인이다.
 * sourceModified는 원천이 알려 준 수정 시각(서울 시각)이며, 우리가 조회한 시각과는 다르다.
 */
public record SourceItem(String sourceId, String contentTypeId, String lcls1, String lcls2, String lcls3, Kind kind, String title,
		String addr1, String addr2, String sidoCode, String sigunguCode, BigDecimal longitude, BigDecimal latitude, String tel,
		String imageUrl, LocalDate startDate, LocalDate endDate, boolean scheduleConflict, String feeText, BigDecimal feeAmount,
		FeeStatus feeStatus, boolean feeConflict, LocalDateTime sourceModified) {
}
