import { IsEmail, IsIn, IsInt, IsNotEmpty, IsNumber, IsPositive, IsString, Max, MaxLength, Min } from 'class-validator';

export class CreateSubscriptionDto {
  @IsEmail()
  payerEmail!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  reason!: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  amount!: number;

  @IsInt()
  @Min(1)
  @Max(12)
  frequency: number = 1;

  @IsIn(['days', 'months'])
  frequencyType: 'days' | 'months' = 'months';
}
