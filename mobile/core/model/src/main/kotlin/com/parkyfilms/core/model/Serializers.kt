package com.parkyfilms.core.model

import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import kotlinx.serialization.KSerializer
import kotlinx.serialization.descriptors.PrimitiveKind
import kotlinx.serialization.descriptors.PrimitiveSerialDescriptor
import kotlinx.serialization.encoding.Decoder
import kotlinx.serialization.encoding.Encoder

abstract class TextSerializer<T>(name: String, private val parse: (String) -> T) : KSerializer<T> {
    override val descriptor = PrimitiveSerialDescriptor("com.parkyfilms.$name", PrimitiveKind.STRING)
    override fun serialize(encoder: Encoder, value: T) = encoder.encodeString(value.toString())
    override fun deserialize(decoder: Decoder): T = parse(decoder.decodeString())
}

object DateSerializer : TextSerializer<LocalDate>("Date", { LocalDate.parse(it.take(10)) })
object TimeSerializer : TextSerializer<LocalTime>("Time", LocalTime::parse)
object InstantSerializer : TextSerializer<Instant>("Instant", Instant::parse)
