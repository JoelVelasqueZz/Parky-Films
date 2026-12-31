package com.parkyfilms.core.data.storage

import android.content.Context
import androidx.room3.Dao
import androidx.room3.Database
import androidx.room3.Entity
import androidx.room3.PrimaryKey
import androidx.room3.Query
import androidx.room3.Room
import androidx.room3.RoomDatabase
import androidx.room3.Upsert
import androidx.sqlite.driver.AndroidSQLiteDriver
import com.parkyfilms.core.data.network.ParkyJson
import kotlinx.serialization.KSerializer
import kotlinx.serialization.serializer

/** La última respuesta buena del servidor, para mostrarla sin conexión */
@Entity(tableName = "documents")
data class Document(@PrimaryKey val name: String, val json: String, val savedAt: Long)

@Dao
interface DocumentDao {
    @Query("SELECT * FROM documents WHERE name = :name")
    suspend fun find(name: String): Document?

    @Upsert
    suspend fun save(document: Document)

    @Query("DELETE FROM documents WHERE name = :name")
    suspend fun delete(name: String)
}

@Database(entities = [Document::class], version = 1)
abstract class ParkyDatabase : RoomDatabase() {
    abstract fun documents(): DocumentDao

    companion object {
        fun open(context: Context): ParkyDatabase =
            Room.databaseBuilder<ParkyDatabase>(context, "parky.db").setDriver(AndroidSQLiteDriver()).build()

        fun inMemory(context: Context): ParkyDatabase =
            Room.inMemoryDatabaseBuilder<ParkyDatabase>(context).setDriver(AndroidSQLiteDriver()).build()
    }
}

/** Lo guardado con ese nombre, o `null` si no hay o lo escribió una versión que ya no se entiende */
internal suspend inline fun <reified T> DocumentDao.read(name: String): T? = read(name, serializer<T>())

internal suspend fun <T> DocumentDao.read(name: String, format: KSerializer<T>): T? =
    find(name)?.let { runCatching { ParkyJson.decodeFromString(format, it.json) }.getOrNull() }

internal suspend inline fun <reified T> DocumentDao.write(name: String, value: T) = write(name, serializer<T>(), value)

internal suspend fun <T> DocumentDao.write(name: String, format: KSerializer<T>, value: T) =
    save(Document(name, ParkyJson.encodeToString(format, value), System.currentTimeMillis()))
